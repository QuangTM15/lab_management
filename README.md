# AI Robotics Lab Management

![Version](https://img.shields.io/badge/version-1.0_Beta-0D9488)
![CI](https://github.com/QuangTM15/lab_management/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/badge/license-MIT-blue)
![Status](https://img.shields.io/badge/status-active_development-22C55E)

Hệ thống quản lý phòng Lab được phát triển dành cho **AI Robotics Lab — Đại học FPT**, nhằm số hóa hoạt động quản lý linh kiện, thiết bị, mượn trả và kết nối thành viên.

Dự án hướng tới một nền tảng dùng chung, có khả năng mở rộng và được tiếp tục phát triển bởi các thế hệ thành viên trong Lab.

**Live website:** https://airblab.vercel.app

## Features

- Dashboard tổng quan theo vai trò người dùng.
- Tra cứu, tìm kiếm và phân loại linh kiện, thiết bị.
- Đăng ký mượn, phê duyệt, bàn giao và xác nhận trả.
- Quản lý kho, nhập kho, kiểm kê và lưu trữ.
- Nhập dữ liệu Excel và xuất báo cáo hệ thống.
- Đồng bộ dữ liệu từ hệ thống sang Google Sheets.
- Danh bạ thành viên và quản lý hồ sơ cá nhân.
- Đăng ký tài khoản, xác minh email và phân quyền.
- Giao diện Light Mode và Dark Mode.

### User Roles

| Role    | Description                                                       |
| ------- | ----------------------------------------------------------------- |
| Member  | Tra cứu linh kiện, đăng ký mượn trả và quản lý hồ sơ cá nhân.     |
| Manager | Quản lý kho và xử lý phiếu mượn trả trong khu vực được phân công. |
| Admin   | Quản lý toàn hệ thống, tài khoản, phân quyền, dữ liệu và báo cáo. |

## Tech Stack

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white)

| Layer        | Technology                                  |
| ------------ | ------------------------------------------- |
| Frontend     | Next.js, React, TypeScript                  |
| Backend      | NestJS, TypeScript                          |
| Database     | PostgreSQL, Prisma ORM                      |
| Integration  | Gmail API, SMTP, Google Sheets API, ExcelJS |
| Development  | npm Workspaces, Docker                      |
| CI/CD        | GitHub Actions                              |
| Beta Hosting | Vercel, Render, Neon                        |

## Project Structure

```text
lab_management/
├── apps/
│   ├── api/                 # Backend application
│   │   ├── prisma/          # Database schema and migrations
│   │   ├── scripts/         # Local setup scripts
│   │   └── src/             # API and business logic
│   └── web/                 # Frontend application
│       ├── public/          # Static assets
│       └── src/             # Pages, components and features
├── packages/                # Shared packages (reserved)
├── tests/                   # Automated tests
├── .github/workflows/       # CI pipeline
├── .env.example             # Environment configuration template
├── compose.yaml             # Local database configuration
├── package.json
├── README.md
└── LICENSE
```

## Getting Started

### Requirements

- Node.js 22.20.x
- npm 10.x
- Git
- Docker Desktop hoặc Docker Engine với Docker Compose

### 1. Clone repository

```bash
git clone https://github.com/QuangTM15/lab_management.git
cd lab_management
npm ci
```

### 2. Configure environment

Tạo các file cấu hình từ template có sẵn.

Windows PowerShell:

```powershell
Copy-Item .env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

Cấu hình dịch vụ gửi email trong `apps/api/.env` bằng SMTP hoặc Gmail API.

Google Sheets là tích hợp tùy chọn, yêu cầu Google Service Account và quyền truy cập bảng tính tương ứng.

Không commit file `.env`, thông tin đăng nhập hoặc private key lên repository.

### 3. Initialize database

Khởi động Docker và chạy:

```bash
npm run accounts:setup
```

Nếu sử dụng database local mới và muốn có dữ liệu kho mẫu:

```bash
npm run db:setup
```

Chỉ sử dụng dữ liệu mẫu trong môi trường phát triển.

### 4. Create administrator

```bash
npm run admin:create
```

Tạo tài khoản Admin đầu tiên thông qua CLI. Hệ thống không cung cấp tài khoản hoặc mật khẩu mặc định.

### 5. Run application

```bash
npm run dev
```

| Service      | URL                              |
| ------------ | -------------------------------- |
| Web          | http://localhost:3000            |
| API          | http://localhost:3001/api        |
| Health Check | http://localhost:3001/api/health |

Trên Windows, có thể sử dụng `npm.cmd` thay cho `npm` nếu PowerShell chặn script.

## Testing

```bash
npm run lint
npm run typecheck
npm run test:accounts
npm run test:data
npm run build
npm audit --omit=dev
```

GitHub Actions tự động kiểm tra chất lượng mã nguồn khi có Push hoặc Pull Request vào nhánh `main`.

Các bài kiểm thử tài khoản sử dụng database local cô lập, không sử dụng database production.

## Development & Contributing

Dự án hiện đang ở giai đoạn **V1.0 Beta** và sẽ tiếp tục được phát triển qua nhiều phiên bản dựa trên nhu cầu thực tế của Lab.

Mọi thành viên đều được khuyến khích tham gia:

- Báo cáo lỗi và đề xuất tính năng thông qua GitHub Issues.
- Cải thiện giao diện và trải nghiệm người dùng.
- Phát triển chức năng mới.
- Bổ sung kiểm thử và tài liệu.

Quy trình đóng góp:

1. Fork hoặc clone repository.
2. Tạo branch riêng cho tính năng hoặc bản sửa lỗi.
3. Thực hiện thay đổi và kiểm thử local.
4. Tạo Pull Request để được review trước khi merge.

Không sử dụng dữ liệu cá nhân, thông tin nội bộ hoặc thông tin xác thực production trong quá trình phát triển.

## License

This project is licensed under the [MIT License](LICENSE).

---

**AI Robotics Lab Management**

Initiated by **To Minh Quang** — FPT University.
