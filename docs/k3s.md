# Section 9 – Deploying TaskFlow on K3s (Ubuntu VM in VirtualBox)

K3s is a lightweight, certified Kubernetes distribution. It ships with
**Traefik** as the default Ingress controller and the **local-path**
StorageClass, so the manifests in [`k8s/`](../k8s) work without changes.

## 1. Create the VM

| Setting | Value |
|---|---|
| ISO | Ubuntu Server 24.04 LTS — **ARM64** on Apple Silicon Macs, AMD64 on Intel/Windows |
| CPU / RAM / Disk | 2 vCPU / 4 GB / 20 GB |
| Adapter 1 | NAT (internet access) |
| Adapter 2 | **Host-only** (`vboxnet0`, 192.168.56.0/24), so the Mac can reach the VM |

> Apple Silicon needs VirtualBox 7.1 or newer: `brew install --cask virtualbox`

During the Ubuntu install, enable **OpenSSH server**. After the first boot, find the
host-only IP address (for example `192.168.56.10`):

```bash
ip -4 addr show | grep 192.168.56
```

If the second adapter has no IP address, add it to netplan:

```bash
sudo tee /etc/netplan/60-hostonly.yaml >/dev/null <<'EOF'
network:
  version: 2
  ethernets:
    enp0s8:            # check the name with: ip link
      dhcp4: true
EOF
sudo netplan apply
```

## 2. Install K3s (inside the VM)

```bash
ssh <user>@192.168.56.10

curl -sfL https://get.k3s.io | INSTALL_K3S_EXEC="--tls-san 192.168.56.10 --write-kubeconfig-mode 644" sh -

sudo systemctl status k3s        # Active: active (running)
kubectl get nodes                # K3s bundles kubectl
```

`--tls-san` adds the VM's IP address to the API server certificate, so kubectl on the Mac can connect.

## 3. Configure kubectl on the Mac to talk to K3s

```bash
# copy the kubeconfig from the VM and point it at the VM's IP address
scp <user>@192.168.56.10:/etc/rancher/k3s/k3s.yaml ~/.kube/k3s.yaml
sed -i '' 's/127.0.0.1/192.168.56.10/' ~/.kube/k3s.yaml
sed -i '' 's/: default/: k3s/g' ~/.kube/k3s.yaml      # rename the context "default" -> "k3s"

# merge it with the existing config (minikube) and switch to it
KUBECONFIG=~/.kube/config:~/.kube/k3s.yaml kubectl config view --flatten > /tmp/kubeconfig \
  && mv /tmp/kubeconfig ~/.kube/config && chmod 600 ~/.kube/config
kubectl config get-contexts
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

The same manifests as on minikube: Namespace, ConfigMap, Secret, PVC, Deployments, Services and Ingress.

```bash
kubectl apply -f k8s/
kubectl get all,configmap,secret,pvc,ingress -n m2-project
kubectl rollout status deploy/backend  -n m2-project
kubectl rollout status deploy/frontend -n m2-project
```

The images are multi-arch (amd64 + arm64), so they run on an ARM VM too.

Or with Helm (install Helm on the Mac with `brew install helm`):

```bash
helm upgrade --install taskflow ./helm/taskflow -n m2-helm --create-namespace \
  --set secrets.dbPassword='MyStrongPass'
```

## 6. Test from the host machine (the Mac)

```bash
# Ingress (Traefik listens on ports 80/443 of the VM)
echo "192.168.56.10 taskflow.local helm.taskflow.local" | sudo tee -a /etc/hosts
curl http://taskflow.local/api/health
open http://taskflow.local

# NodePort alternative
curl http://192.168.56.10:30080/api/info
```

## Cleanup

```bash
kubectl delete -f k8s/
# uninstall K3s entirely (inside the VM)
/usr/local/bin/k3s-uninstall.sh
```
