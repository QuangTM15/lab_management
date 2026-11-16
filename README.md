# AI Robotics Lab Management System

Nền tảng quản lý kho nội bộ của AI Robotics Lab, phiên bản `0.1.0`, hướng đến khoảng 20–100 người dùng. Task 001 khởi tạo monorepo, trang chủ tối giản và API health-check. Yêu cầu sản phẩm nằm trong [docs/SRS.md](docs/SRS.md); tài liệu này được giữ nguyên.

## Công nghệ và cấu trúc

- Frontend: Next.js App Router, React, TypeScript strict, Tailwind CSS.
- Backend: NestJS, TypeScript strict, REST API, kiến trúc Modular Monolith.
- Công cụ: npm workspaces, ESLint; các ứng dụng có lệnh build và typecheck riêng.

```text
lab_management/
├── apps/
│   ├── web/
│   │   ├── src/app/             # Layout, trang chủ, CSS
│   │   ├── src/components/      # Kiểm tra kết nối API từ trình duyệt
│   │   └── package.json
│   └── api/
│       ├── src/config/         # Đọc và kiểm tra biến môi trường
│       ├── src/health/         # HealthModule và controller
│       ├── src/app.module.ts
│       ├── src/main.ts
│       └── package.json
├── packages/                   # Dành cho contracts dùng chung khi cần
├── docs/
│   ├── SRS.md
│   └── architecture.md
├── tests/                      # Smoke checks cho ứng dụng đang chạy
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

Workspaces được khai báo bằng `apps/*` và `packages/*`. Chạy các lệnh bên dưới từ thư mục gốc. Chi tiết ranh giới ứng dụng và định hướng mở rộng nằm trong [docs/architecture.md](docs/architecture.md).

## Môi trường phát triển

Sử dụng Node.js 22.20 trở lên trong dòng 22.x, npm 10.x và Git. Máy khởi tạo có Node.js `22.20.0`, npm `10.9.3`, Git `2.55.0.windows.5`.

Các ví dụ dùng PowerShell trên Windows. Dùng `npm.cmd` để chạy npm khi execution policy chặn `npm.ps1`; không cần đổi execution policy. Trên terminal khác có thể dùng `npm` tương ứng. Cần truy cập npm registry để cài dependencies và hai cổng trống `3000`, `3001`.

## Cài đặt và cấu hình

```powershell
Set-Location D:\lab_management
npm.cmd install
```

Lần cài thành công đầu tiên tạo `package-lock.json` tại gốc. Giữ lockfile cùng mã nguồn để các máy dùng chung cây dependency; sau khi đã có lockfile, dùng `npm.cmd ci` cho cài đặt tái lập. Không cài riêng từng workspace.

Các giá trị mặc định đủ để chạy local. Khi cần cấu hình riêng, tạo các file môi trường từ mẫu, giữ nguyên file đã có:

```powershell
if (-not (Test-Path apps/api/.env)) {
  Copy-Item .env.example apps/api/.env
}
if (-not (Test-Path apps/web/.env.local)) {
  Copy-Item .env.example apps/web/.env.local
}
```

| Biến | Ứng dụng đọc | Mặc định | Ý nghĩa |
|---|---|---|---|
| `API_PORT` | API | `3001` | Cổng HTTP của backend |
| `WEB_ORIGIN` | API | `http://localhost:3000` | Origin frontend được phép qua CORS |
| `NEXT_PUBLIC_API_URL` | Web | `http://localhost:3001/api` | URL gốc API mà trình duyệt gọi |

API đọc `apps/api/.env` bằng `loadEnvFile` có sẵn trong Node.js; biến đã có trong môi trường tiến trình được ưu tiên. Next.js đọc `apps/web/.env.local`. File `.env` ở thư mục gốc không được tự động nạp. Mỗi ứng dụng chỉ sử dụng các biến của mình, nên có thể xóa các dòng không liên quan trong bản sao.

`WEB_ORIGIN` là một origin HTTP/HTTPS, không gồm đường dẫn, query hoặc fragment. `API_PORT` phải là số nguyên từ 1 đến 65535. Khi đổi cổng backend, cập nhật cả URL phía frontend. Khởi động lại ứng dụng sau khi đổi cấu hình; thay đổi `NEXT_PUBLIC_API_URL` cho production cần build lại frontend vì giá trị này được đưa vào mã chạy trên trình duyệt. Chỉ đặt cấu hình công khai trong biến `NEXT_PUBLIC_*`; các file môi trường local được bỏ qua bởi Git.

## Chạy ứng dụng

Chạy cả hai ứng dụng:

```powershell
npm.cmd run dev
```

Hoặc mở hai terminal và chạy riêng:

```powershell
# Terminal 1 — http://localhost:3000
npm.cmd run dev:web
```

```powershell
# Terminal 2 — http://localhost:3001
npm.cmd run dev:api
```

Trang chủ hiển thị `AI Robotics Lab Management System`, `Version 0.1.0`, `Development Environment` và trạng thái kết nối backend. Sau khi cả hai server sẵn sàng, tải lại trang để thực hiện kiểm tra kết nối. Component gọi health endpoint một lần khi được mount.

API health-check:

```powershell
Invoke-RestMethod http://localhost:3001/api/health
```

Kết quả JSON mong đợi với HTTP 200:

```json
{
  "status": "ok",
  "service": "lab-management-api"
}
```

## Kiểm tra và production build

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
```

Sau build, có thể chạy bản production trong hai terminal:

```powershell
npm.cmd run start --workspace @lab-management/web
```

```powershell
npm.cmd run start --workspace @lab-management/api
```

Khi hai ứng dụng đang chạy với cấu hình local mặc định, chạy smoke checks ở terminal khác:

```powershell
npm.cmd run test:smoke
```

Smoke checks dùng công cụ sẵn có của Node.js để kiểm tra HTTP, payload health, CORS và nội dung trang chủ. Lệnh này không khởi động server và không thay thế kiểm tra JavaScript trong trình duyệt.

Để xác nhận frontend gọi backend, mở `http://localhost:3000`, đợi dòng `Backend connection: Connected`, rồi kiểm tra Network trong DevTools: yêu cầu `http://localhost:3001/api/health` trả HTTP 200 với JSON đúng và không có lỗi CORS. Nếu hiển thị `Unavailable`, kiểm tra backend, URL môi trường, CORS và tải lại trang. Mở bằng `localhost` để khớp origin mặc định; `127.0.0.1` là origin khác.

Tại lần khởi tạo, truy cập npm registry trong môi trường thực thi bị từ chối với `EACCES`, cache không đủ để cài offline. Vì vậy dependencies chưa cài thành công, lockfile chưa được tạo và các bước chạy ứng dụng, lint, typecheck, build cùng kiểm tra trình duyệt chưa được xác nhận đạt. Cần thực hiện các lệnh trên trong môi trường có quyền truy cập registry để hoàn tất nghiệm thu Task 001.

## Phạm vi và bước tiếp theo

Task 001 chưa triển khai đăng nhập, RBAC, kho, mượn/trả, đồng bộ Sheets, realtime, Swagger, Prisma hoặc kết nối Supabase/PostgreSQL. Không có bảng database hay thông tin xác thực thật. Thư mục `packages/` chỉ dành chỗ cho contracts có nhu cầu tái sử dụng rõ ràng.

Sau khi hoàn tất kiểm tra Task 001, đề xuất Task 002 rà soát SRS, chốt ERD và ranh giới module trước khi cấu hình tầng dữ liệu. Chỉ thực hiện task tiếp theo sau khi được phê duyệt. Việc commit, tạo remote hoặc push mã nguồn cần theo chỉ dẫn riêng của chủ dự án.
