require("dotenv").config();
const dns = require("dns");
if (process.env.DNS_SERVERS) {
  dns.setServers(process.env.DNS_SERVERS.split(",").map((s) => s.trim()).filter(Boolean));
}
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Permission = require("./models/Permission");
const Role = require("./models/Role");
const User = require("./models/User");

const PERMISSIONS = [
  ["users:read", "Xem danh sách và chi tiết người dùng"],
  ["users:create", "Tạo người dùng"],
  ["users:update", "Sửa thông tin, khóa/mở khóa người dùng"],
  ["users:delete", "Xóa người dùng"],
  ["roles:read", "Xem role và quyền của role"],
  ["roles:create", "Tạo role"],
  ["roles:update", "Sửa role, thay bộ quyền của role"],
  ["roles:delete", "Xóa role"],
  ["roles:assign", "Gán / gỡ role cho người dùng"],
  ["permissions:read", "Xem danh mục quyền"],
].map(([code, description]) => ({
  code,
  resource: code.split(":")[0],
  action: code.split(":")[1],
  description,
}));

const ROLES = [
  {
    code: "super-admin",
    name: "Quản trị viên tối cao",
    description: "Toàn quyền quản trị hệ thống, người dùng và vai trò",
    isSystem: true,
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: "user-manager",
    name: "Quản lý người dùng",
    description: "Xem, tạo, sửa, khóa/mở khóa người dùng và gán vai trò",
    isSystem: true,
    permissions: [
      "users:read",
      "users:create",
      "users:update",
      "roles:read",
      "roles:assign",
      "permissions:read",
    ],
  },
  {
    code: "auditor",
    name: "Kiểm toán viên",
    description: "Chỉ xem danh sách người dùng, vai trò và danh mục quyền",
    isSystem: true,
    permissions: ["users:read", "roles:read", "permissions:read"],
  },
  {
    code: "member",
    name: "Thành viên",
    description: "Vai trò mặc định, chỉ xem hồ sơ cá nhân (/me)",
    isSystem: true,
    permissions: [],
  },
  {
    code: "tro-giang",
    name: "Trợ giảng",
    description: "Vai trò tự tạo: hỗ trợ xem danh sách người dùng và vai trò",
    isSystem: false,
    permissions: ["users:read", "roles:read"],
  },
];

// Dữ liệu tối thiểu: sinh viên ở đầu danh sách + 4 tài khoản giảng viên + bạn cùng lớp
const USERS = [
  {
    email: "hieu.lc2416200@sis.hust.edu.vn",
    fullName: "Lý Công Hiếu",
    phone: "+84912345600",
    password: "Admin@2026",
    roles: ["super-admin"],
  },
  // 4 tài khoản riêng để giảng viên chấm bài trên bản online
  {
    email: "gv.admin@sis.hust.edu.vn",
    fullName: "GV Kiểm Thử Super Admin",
    phone: "+84912345601",
    password: "GvTest@2026",
    roles: ["super-admin"],
  },
  {
    email: "gv.manager@sis.hust.edu.vn",
    fullName: "GV Kiểm Thử User Manager",
    phone: "+84912345602",
    password: "GvTest@2026",
    roles: ["user-manager"],
  },
  {
    email: "gv.auditor@sis.hust.edu.vn",
    fullName: "GV Kiểm Thử Auditor",
    phone: "+84912345603",
    password: "GvTest@2026",
    roles: ["auditor"],
  },
  {
    email: "gv.member@sis.hust.edu.vn",
    fullName: "GV Kiểm Thử Member",
    phone: "+84912345604",
    password: "GvTest@2026",
    roles: ["member"],
  },
  // Các tài khoản mẫu khác (bạn có thể thay bằng tên thật các bạn trong lớp)
  {
    email: "an.nguyen@sis.hust.edu.vn",
    fullName: "Nguyễn Văn An",
    phone: "+84912345605",
    password: "User@2026",
    roles: ["user-manager"],
  },
  {
    email: "binh.tran@sis.hust.edu.vn",
    fullName: "Trần Thị Bình",
    phone: "+84912345606",
    password: "User@2026",
    roles: ["auditor"],
  },
  {
    email: "cuong.le@sis.hust.edu.vn",
    fullName: "Lê Minh Cường",
    phone: "+84912345607",
    password: "User@2026",
    roles: ["tro-giang"],
  },
  {
    email: "dung.pham@sis.hust.edu.vn",
    fullName: "Phạm Thu Dung",
    phone: "+84912345608",
    password: "User@2026",
    roles: ["member"],
  },
  {
    email: "giang.hoang@sis.hust.edu.vn",
    fullName: "Hoàng Hải Giang",
    phone: "+84912345609",
    password: "User@2026",
    roles: ["member"],
  },
  {
    email: "khanh.nguyen@sis.hust.edu.vn",
    fullName: "Nguyễn Quốc Khánh",
    phone: "+84912345610",
    password: "User@2026",
    roles: ["member"],
  },
  {
    email: "linh.vu@sis.hust.edu.vn",
    fullName: "Vũ Thùy Linh",
    phone: "+84912345611",
    password: "User@2026",
    roles: ["member"],
  },
];

async function runSeed() {
  if (!process.env.MONGODB_URI) {
    throw new Error("Thiếu biến môi trường MONGODB_URI trong backend/.env");
  }
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([
    Permission.deleteMany({}),
    Role.deleteMany({}),
    User.deleteMany({}),
  ]);
  await Promise.all([Permission.init(), Role.init(), User.init()]);

  await Permission.insertMany(PERMISSIONS);
  const roles = await Role.insertMany(ROLES);
  const roleId = Object.fromEntries(roles.map((r) => [r.code, r._id]));

  // Tạo ngược thời gian nhẹ để tài khoản sinh viên (USERS[0]) có createdAt mới nhất -> đứng đầu khi sort=-createdAt
  const baseTime = Date.now();
  for (let i = 0; i < USERS.length; i++) {
    const u = USERS[i];
    const ts = new Date(baseTime - i * 1000);
    await User.create({
      email: u.email,
      fullName: u.fullName,
      phone: u.phone ?? null,
      passwordHash: await bcrypt.hash(u.password, 10),
      roles: u.roles.map((code) => roleId[code]),
      createdAt: ts,
      updatedAt: ts,
    });
  }

  console.log(
    `Đã tạo ${PERMISSIONS.length} quyền, ${roles.length} role, ${USERS.length} người dùng.`
  );
  await mongoose.disconnect();
}

runSeed().catch((err) => {
  console.error("Seed lỗi:", err.message);
  process.exit(1);
});
