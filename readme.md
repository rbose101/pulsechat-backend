# 💬 PulseChat Backend

A containerized, real-time chat backend built with **Node.js**, **Express**, and **Socket.io**, featuring JWT authentication, Redis-backed room presence, MongoDB message persistence, and Cloudinary image uploads.

## 🛠️ Tech Stack

* **Runtime & Framework:** Node.js 22 (ESM), Express
* **Real-Time Engine:** Socket.io
* **Databases:** MongoDB (Mongoose) & Redis (Upstash)
* **Media Storage:** Cloudinary + Multer
* **Logging & Ops:** Pino structured logging, graceful `SIGTERM` shutdown, Docker (`node:22-alpine`)

## 🔑 Environment Variables

Create a `.env` file in the project root:

```env
PORT=3000
NODE_ENV=development
LOG_LEVEL=info

DB_URL=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/pulsechat?retryWrites=true&w=majority
REDIS_URL=rediss://default:<password>@<endpoint>.upstash.io:6379
JWT_SECRET=your_super_secret_jwt_key

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5500
```

## 🚀 Running Locally

### Option 1: Node.js (`nodemon`)
```bash
npm install
npm run dev
```

### Option 2: Docker
```bash
docker build -t pulsechat-backend .
docker run --rm --env-file .env -p 3000:3000 pulsechat-backend
```

Verify the server and database connections at `http://localhost:3000/health`.

## 📡 API & Socket.io Overview

### HTTP Endpoints
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Returns server, MongoDB, and Redis connection status |
| `POST` | `/register` | Public | Creates a new user (`{ username, password }`) |
| `POST` | `/login` | Public | Authenticates user and returns a JWT (`{ token }`) |
| `POST` | `/upload` | Bearer JWT | Uploads an image (`multipart/form-data`, field: `image`) to Cloudinary |

### Socket.io Events
* **Client → Server:** `join_room`, `send_message`, `typing`, `stop_typing`
* **Server → Client:** `room_history`, `room_users`, `receive_message`, `system_message`, `user_typing`, `user_stop_typing`