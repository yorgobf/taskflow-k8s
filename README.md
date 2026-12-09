# TaskFlow on Kubernetes

AIDE 501 DevOps – Assignment 3: deploying a three-tier application with Docker, Kubernetes (minikube and K3s), Helm and GitHub Actions.

TaskFlow is a task manager built in assignments 1 and 2:

| Tier | Technology | Image |
|---|---|---|
| Frontend | React (Vite) served by Nginx, which forwards `/api` to the backend | `yorgoboufayad/taskflow-frontend` |
| Backend | Node.js + Express REST API (port 4000) | `yorgoboufayad/taskflow-backend` |
| Database | PostgreSQL 16 with a persistent volume | `postgres:16-alpine` |

```
Browser ──► Ingress (taskflow.local) ──► frontend Service ──► frontend Pods (Nginx)
                                                                   │ /api
                                                                   ▼
                                          backend Service ──► backend Pods (Express)
                                                                   │
                                                                   ▼
                                          postgres Service ──► postgres Pod ──► PVC
```

## Repository layout

```
.
├── backend/                  Express API + Dockerfile
├── frontend/                 React app, Nginx config template + Dockerfile
├── docker-compose.yml        local run with Docker Compose
├── .env.example              Compose settings (copy to .env)
├── k8s/                      plain Kubernetes manifests (kubectl apply -f k8s/)
│   ├── 00-namespace.yaml     namespace m2-project
│   ├── 01-configmap.yaml     APP_ENV, DB_HOST, DB_PORT, DB_NAME, BACKEND_URL
│   ├── 02-secret.yaml        DB_USER, DB_PASSWORD
│   ├── 03-postgres-pvc.yaml  1Gi PersistentVolumeClaim
│   ├── 04-postgres.yaml      database Deployment + ClusterIP Service
│   ├── 05-backend.yaml       backend Deployment (3 replicas) + ClusterIP Service
│   ├── 06-frontend.yaml      frontend Deployment (3 replicas) + NodePort Service
│   └── 07-ingress.yaml       Ingress for taskflow.local (and any host/IP)
├── helm/taskflow/            Helm chart (section 10)
├── docs/k3s.md               K3s on an Ubuntu EC2 instance (section 9)
└── .github/workflows/        CI/CD pipeline (section 11)
```

### API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | API and database health |
| GET | `/api/info` | which Pod answered, environment, version |
| GET/POST | `/api/tasks` | list (`?status=pending\|completed`) / create |
| GET/PATCH/DELETE | `/api/tasks/:id` | read / update / delete one task |
| GET | `/api/stats` | task statistics |

---

## 1. Git workflow

Each part of the work was done on its own branch and merged into `main` through a pull request:

| Branch | Content |
|---|---|
| `feature/docker-hub` | configurable Nginx, `/api/info`, Compose with Docker Hub images |
| `feature/k8s-manifests` | Kubernetes YAML manifests |
| `feature/helm-chart` | Helm chart |
| `feature/ci-k8s` | GitHub Actions pipeline |
| `docs/readme` | this documentation |

```bash
git checkout -b feature/k8s-manifests
git add k8s/ && git commit -m "Add Kubernetes manifests for the m2-project namespace"
git push -u origin feature/k8s-manifests
gh pr create --base main --title "Kubernetes manifests" --body "..."
gh pr merge --merge
```

## 2. Docker

```bash
cp .env.example .env                 # set DB_PASSWORD, DOCKERHUB_USER, TAG
docker compose up -d --build         # build the images and start db, backend, frontend
docker compose ps
curl localhost/api/health            # {"status":"ok","database":"connected"}
open http://localhost
docker compose down                  # data is kept in the db-data volume
```

> **502 errors / `password authentication failed` in the backend logs?** PostgreSQL
> only applies `DB_PASSWORD` when the volume is first created. If you change the
> password afterwards, reset the volume (this deletes the data):
> `docker compose down -v && docker compose up -d`

- **Container communication:** all services share the `taskflow` network. The backend reaches the database at `db:5432`, and Nginx forwards `/api` to `http://backend:4000` (the `BACKEND_URL` variable).
- **Persistent storage:** the named volume `db-data` is mounted at `/var/lib/postgresql/data`.
- **Environment variables:** `DB_*`, `APP_ENV` and `BACKEND_URL`, read from `.env`.

Build two versions (multi-arch, so they also run on ARM machines and VMs) and push them to Docker Hub:

```bash
docker login -u yorgoboufayad
docker buildx create --use --name multi 2>/dev/null || docker buildx use multi
for v in 1.0 1.1; do
  for s in backend frontend; do
    docker buildx build --platform linux/amd64,linux/arm64 \
      --build-arg APP_VERSION=$v -t yorgoboufayad/taskflow-$s:$v --push ./$s
  done
done
```

The version is shown in the navbar and in `/api/info`, which makes the rolling update in section 8 visible.

## 3. Kubernetes environment setup

```bash
brew install --cask docker           # Docker Desktop
brew install kubectl minikube helm

minikube start --driver=docker --cpus=4 --memory=4096
minikube status
minikube addons enable ingress
minikube addons enable metrics-server

kubectl cluster-info
kubectl get nodes -o wide
kubectl version                      # client and server versions
minikube kubectl -- version          # minikube's bundled kubectl
```

## 4. Deploy the application (namespace `m2-project`)

```bash
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-configmap.yaml -f k8s/02-secret.yaml
kubectl apply -f k8s/03-postgres-pvc.yaml -f k8s/04-postgres.yaml     # database + storage
kubectl apply -f k8s/05-backend.yaml                                   # backend
kubectl apply -f k8s/06-frontend.yaml                                  # frontend
kubectl apply -f k8s/07-ingress.yaml                                   # ingress
# or everything at once: kubectl apply -f k8s/

kubectl config set-context --current --namespace=m2-project            # optional: default namespace
kubectl get all,pvc,ingress -n m2-project
kubectl get pv
```

How the parts talk to each other:

- **Backend → database:** the ConfigMap sets `DB_HOST=postgres`, the name of the `postgres` Service. The credentials come from the Secret.
- **Frontend → backend:** Nginx forwards `/api` to `BACKEND_URL=http://backend.m2-project.svc.cluster.local:4000`. Nginx resolves this name through kube-dns at request time.
- **Services:** `postgres` and `backend` are ClusterIP (internal only). `frontend` is NodePort 30080.

Expose and verify:

```bash
# Option A – Ingress (macOS + docker driver needs a tunnel; leave it running)
minikube tunnel
echo "127.0.0.1 taskflow.local" | sudo tee -a /etc/hosts
open http://taskflow.local

# Option B – NodePort through minikube
minikube service frontend -n m2-project

# Option C – port-forward
kubectl port-forward -n m2-project svc/frontend 8080:80

curl http://taskflow.local/api/health
curl -X POST http://taskflow.local/api/tasks -H 'Content-Type: application/json' -d '{"title":"Hello k8s","priority":"high"}'
curl http://taskflow.local/api/stats
```

Persistent storage test: tasks survive deleting the database Pod.

```bash
kubectl delete pod -n m2-project -l app=postgres
kubectl wait --for=condition=ready pod -l app=postgres -n m2-project --timeout=90s
curl http://taskflow.local/api/stats
```

## 5. Scaling

```bash
kubectl get deploy -n m2-project                          # backend/frontend 3/3
kubectl scale deployment backend  --replicas=5 -n m2-project
kubectl scale deployment frontend --replicas=5 -n m2-project
kubectl get pods -n m2-project -l app=backend -o wide     # verify: 5 Pods
kubectl get deploy -n m2-project
for i in $(seq 6); do curl -s http://taskflow.local/api/info; echo; done   # different hostnames = load balancing

kubectl scale deployment backend  --replicas=2 -n m2-project
kubectl scale deployment frontend --replicas=2 -n m2-project
kubectl get pods -n m2-project
```

## 6. Self-healing

```bash
kubectl get pods -n m2-project -l app=backend
kubectl delete pod <backend-pod-name> -n m2-project
kubectl get pods -n m2-project -l app=backend -w          # a new Pod (new name, AGE a few seconds) replaces it
kubectl describe deployment backend -n m2-project | grep Replicas
```

The Deployment's ReplicaSet notices that fewer Pods are running than desired and creates a replacement.

## 7. ConfigMaps and Secrets

The manifests create `taskflow-config` and `taskflow-secret`. They can also be created imperatively:

```bash
kubectl create configmap demo-config --from-literal=APP_COLOR=blue -n m2-project
kubectl create secret generic demo-secret --from-literal=API_KEY=s3cr3t -n m2-project

# inspect
kubectl get configmaps,secrets -n m2-project
kubectl describe configmap taskflow-config -n m2-project
kubectl describe secret taskflow-secret -n m2-project                 # values hidden
kubectl get secret taskflow-secret -n m2-project -o yaml              # base64-encoded
kubectl get secret taskflow-secret -n m2-project -o jsonpath='{.data.DB_PASSWORD}' | base64 -d

# used as environment variables inside the Pods
kubectl exec -n m2-project deploy/backend -- printenv | grep -E 'APP_ENV|DB_'
curl http://taskflow.local/api/info                                   # "environment":"production" comes from the ConfigMap
```

- **ConfigMap → environment:** the backend uses `envFrom.configMapRef` (all keys), and the frontend uses `configMapKeyRef` (`BACKEND_URL`).
- **Secret → environment:** the backend and PostgreSQL use `secretKeyRef` for `DB_USER` and `DB_PASSWORD`.

To change a value: edit the ConfigMap, then restart the Pods (environment variables are only read when a container starts):

```bash
kubectl patch configmap taskflow-config -n m2-project -p '{"data":{"APP_ENV":"staging"}}'
kubectl rollout restart deployment backend -n m2-project
```

## 8. Rolling updates and rollbacks

```bash
kubectl set image deployment/backend  backend=yorgoboufayad/taskflow-backend:1.1   -n m2-project
kubectl set image deployment/frontend frontend=yorgoboufayad/taskflow-frontend:1.1 -n m2-project
kubectl annotate deployment/backend  kubernetes.io/change-cause="update to 1.1" -n m2-project
kubectl annotate deployment/frontend kubernetes.io/change-cause="update to 1.1" -n m2-project

kubectl rollout status deployment/backend -n m2-project       # monitor
kubectl get pods -n m2-project -w
curl http://taskflow.local/api/info                           # "version":"1.1" (navbar shows v1.1)

kubectl rollout history deployment/backend -n m2-project
kubectl rollout history deployment/backend -n m2-project --revision=2

kubectl rollout undo deployment/backend  -n m2-project        # back to 1.0
kubectl rollout undo deployment/frontend -n m2-project
# or a specific revision: kubectl rollout undo deployment/backend --to-revision=1 -n m2-project
kubectl rollout status deployment/backend -n m2-project
curl http://taskflow.local/api/info                           # "version":"1.0"
```

`maxSurge: 1` and `maxUnavailable: 0` replace the Pods one at a time without downtime.

## 9. K3s

See **[docs/k3s.md](docs/k3s.md)**. K3s runs on an **Ubuntu EC2 instance** (instead of a local VirtualBox VM, since the development machine is an Apple Silicon Mac). The guide covers creating the server, installing K3s, connecting kubectl from the Mac, deploying the same `k8s/` manifests (Traefik Ingress and local-path PVC) and testing from the host.

## 10. Helm

```
helm/taskflow/
├── Chart.yaml
├── values.yaml
├── charts/
└── templates/
    ├── _helpers.tpl
    ├── deployment.yaml     postgres, backend and frontend Deployments
    ├── service.yaml        the three Services
    ├── ingress.yaml
    ├── configmap.yaml
    ├── secret.yaml
    ├── pvc.yaml            database storage
    └── NOTES.txt
```

`values.yaml` controls the frontend and backend images and tags, `replicaCount`, Service types and ports, `ingress.host`, the extra environment variables (`env`), the application configuration (`config`) and the secrets.

```bash
helm lint helm/taskflow
helm template taskflow helm/taskflow | less                    # render without installing

helm install taskflow helm/taskflow -n m2-helm --create-namespace \
  --set secrets.dbPassword='MyStrongPass'
helm list -n m2-helm
kubectl get all -n m2-helm
echo "127.0.0.1 helm.taskflow.local" | sudo tee -a /etc/hosts && open http://helm.taskflow.local

# customise: upgrade to 1.1 with 4 replicas
helm upgrade taskflow helm/taskflow -n m2-helm --reuse-values \
  --set frontend.image.tag=1.1 --set backend.image.tag=1.1 --set replicaCount=4
helm history taskflow -n m2-helm
helm rollback taskflow 1 -n m2-helm

helm uninstall taskflow -n m2-helm        # the PVC is kept (resource-policy: keep)
```

## 11. CI/CD with GitHub Actions

[`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) runs on every pull request and every push to `main`:

1. **lint:** `helm lint`, then validates `k8s/` and the rendered chart against the Kubernetes schemas (kubeconform).
2. **build:** builds multi-arch images. On `main` it pushes them to Docker Hub as `latest` and `sha-<commit>`. A tag `v1.2` also pushes `1.2`. Pull requests only build.
3. **deploy-test:** creates a temporary Kubernetes cluster (kind) on the runner, deploys the new images with Helm, waits for the rollout and runs smoke tests through the frontend Service.
4. **deploy** (optional): runs `helm upgrade --install` on your own cluster (minikube or K3s) through a self-hosted runner. GitHub's cloud runners cannot reach a laptop or VM.

Repository settings (**Settings → Secrets and variables → Actions**):

| Name | Type | Value |
|---|---|---|
| `DOCKERHUB_USERNAME` | secret | `yorgoboufayad` |
| `DOCKERHUB_TOKEN` | secret | Docker Hub access token (Account settings → Personal access tokens, Read & Write) |
| `DB_PASSWORD` | secret | database password for the self-hosted deploy |
| `DEPLOY_SELF_HOSTED` | variable | `true` to enable the deploy job |

Self-hosted runner on the Mac: go to **Settings → Actions → Runners → New self-hosted runner**, follow the macOS steps, then run `./run.sh`. The runner uses the local `kubectl` context (`minikube` or `k3s`).

## Cleanup

```bash
kubectl delete namespace m2-project m2-helm
minikube stop          # or: minikube delete
```
