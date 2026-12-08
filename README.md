# IT4409 – Bài tập Fullstack: Quản lý Người dùng & Phân quyền RBAC

Sinh viên thực hiện: **Lý Công Hiếu** – MSSV: **202416200** (`hieu.lc2416200@sis.hust.edu.vn`)

## 1. Cấu trúc dự án

```text
.
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── seed.js
│   ├── server.js
│   ├── middleware/
│   │   └── auth.js
│   ├── models/
│   │   ├── Permission.js
│   │   ├── Role.js
│   │   └── User.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── permissions.js
│   │   ├── roles.js
│   │   └── users.js
│   ├── tests/
│   │   └── unit_helpers.test.mjs
│   └── utils/
│       ├── http.js
│       └── rbac.js
├── frontend/
│   ├── index.html
│   └── vercel.json
└── postman/
    └── Ex3_RBAC_Collection.json
```

## 2. Chạy ở máy local

### Backend
1. Cấu hình `backend/.env` (dựa trên `backend/.env.example`), điền `MONGODB_URI` trỏ tới MongoDB Atlas (database `it4409_rbac`).
2. Cài dependencies, nạp dữ liệu mẫu và chạy server:
   ```bash
   cd backend
   npm install
   npm run seed
   npm start
   ```
3. Chạy unit tests:
   ```bash
   npm test
   ```

### Frontend
Mở `frontend/index.html` bằng **VS Code Live Server** (`http://127.0.0.1:5500`) — không mở trực tiếp qua `file://` để tránh lỗi CORS.

### Kiểm thử Postman (T01–T24)
Import file `postman/Ex3_RBAC_Collection.json` vào Postman, kiểm tra biến `baseUrl` (`http://localhost:3001/api/v1` hoặc URL Backend online), rồi chạy **Collection Runner**.

## 3. Tài khoản mẫu (sau khi `npm run seed`)
- Cá nhân (super-admin): `hieu.lc2416200@sis.hust.edu.vn` / `Admin@2026`
- 4 tài khoản kiểm thử giảng viên:
  - `gv.admin@sis.hust.edu.vn` / `GvTest@2026` (`super-admin`)
  - `gv.manager@sis.hust.edu.vn` / `GvTest@2026` (`user-manager`)
  - `gv.auditor@sis.hust.edu.vn` / `GvTest@2026` (`auditor`)
  - `gv.member@sis.hust.edu.vn` / `GvTest@2026` (`member`)
