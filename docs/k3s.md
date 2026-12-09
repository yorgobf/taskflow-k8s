# Section 9 – Deploying TaskFlow on K3s (Ubuntu on AWS EC2)

K3s is a lightweight, certified Kubernetes distribution. It ships with
**Traefik** as the default Ingress controller and the **local-path**
StorageClass, so the manifests in [`k8s/`](../k8s) work without changes.

The Ubuntu Linux environment is an **AWS EC2 instance** instead of a local
VirtualBox VM (the development machine is an Apple Silicon Mac). The steps after
"Create the server" are the same on any Ubuntu machine or VM.

## 1. Create the server (AWS Console → EC2 → Launch instance)

| Setting | Value |
|---|---|
| Name | `taskflow-k3s` |
| AMI | **Ubuntu Server 24.04 LTS** (64-bit x86) |
| Instance type | **t3.small** (2 vCPU, 2 GB RAM). 1 GB types are too small for K3s + the app |
| Key pair | an existing key pair (e.g. `taskflow-key`) or a new one; keep the `.pem` |
| Storage | 20 GB gp3 |
| Security group | inbound rules below |

| Port | Source | Purpose |
|---|---|---|
| 22 (SSH) | My IP | administration |
| 6443 (TCP) | My IP | Kubernetes API, for `kubectl` from the Mac |
| 80 (HTTP) | My IP (or anywhere) | the application through the Traefik Ingress |
| 30080 (TCP) | My IP | optional: the frontend NodePort |

Note the instance's **Public IPv4 address**, written as `<EC2-IP>` below.
It changes when the instance is stopped and started, unless you attach an Elastic IP.

## 2. Install K3s (on the server)

```bash
chmod 400 ~/.ssh/taskflow-key.pem
ssh -i ~/.ssh/taskflow-key.pem ubuntu@<EC2-IP>

# --tls-san adds the public IP to the API certificate so kubectl on the Mac can connect
curl -sfL https://get.k3s.io | INSTALL_K3S_EXEC="--tls-san <EC2-IP> --write-kubeconfig-mode 644" sh -

sudo systemctl status k3s        # active (running)
kubectl get nodes                # K3s bundles kubectl
exit
```

## 3. Configure kubectl on the Mac to talk to K3s

```bash
scp -i ~/.ssh/taskflow-key.pem ubuntu@<EC2-IP>:/etc/rancher/k3s/k3s.yaml ~/.kube/k3s.yaml
sed -i '' 's/127.0.0.1/<EC2-IP>/; s/: default/: k3s/g' ~/.kube/k3s.yaml   # server address + context name "k3s"

# merge it with the existing config (minikube) and switch to it
cp ~/.kube/config ~/.kube/config.backup
KUBECONFIG=~/.kube/config:~/.kube/k3s.yaml kubectl config view --flatten > /tmp/kubeconfig \
  && mv /tmp/kubeconfig ~/.kube/config && chmod 600 ~/.kube/config
kubectl config get-contexts           # minikube and k3s
kubectl config use-context k3s
```

## 4. Verify the cluster

```bash
kubectl cluster-info
kubectl get nodes -o wide
kubectl version
kubectl get storageclass          # local-path (default)
kubectl get ingressclass          # traefik
kubectl get pods -n kube-system   # coredns, traefik, local-path-provisioner, metrics-server
```

## 5. Deploy TaskFlow

These are the same manifests as on minikube: Namespace, ConfigMap, Secret, PVC, Deployments, Services and Ingress.

```bash
kubectl apply -f k8s/
kubectl get all,configmap,secret,pvc,ingress -n m2-project
kubectl rollout status deploy/backend  -n m2-project
kubectl rollout status deploy/frontend -n m2-project
```

## 6. Test from the host machine (the Mac)

```bash
curl http://<EC2-IP>/api/health        # Ingress (Traefik, port 80)
curl http://<EC2-IP>/api/info
curl http://<EC2-IP>:30080/api/health  # NodePort alternative
open http://<EC2-IP>
```

## 7. Switch back to minikube and clean up

```bash
kubectl config use-context minikube

# when done: stop or terminate the instance in the EC2 console (it costs money while running)
```
