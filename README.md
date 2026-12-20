# AI Robotics Lab · Kho linh kiện

Bản demo tra cứu chạy trên máy cá nhân. Dữ liệu mẫu gồm 17 loại linh kiện với 18 dòng tồn kho theo khu. Chưa có đăng nhập, nhập kho, mượn trả hoặc đồng bộ Google Sheets.

## Chạy lần đầu trên Windows

Dùng Node.js 22.20.x, npm 10 và Docker Desktop đang chạy Linux containers. Mở PowerShell ở thư mục gốc của repo và chạy lần lượt từng lệnh.

```powershell
npm.cmd ci
npm.cmd run db:setup
npm.cmd run dev
```

Mở [Kho linh kiện](http://localhost:3000) và thử tìm `esp32s3`.

## Cấu trúc

- `apps/web` — Next.js, React và TypeScript.
- `apps/api` — NestJS, Prisma và PostgreSQL.
