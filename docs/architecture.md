# Kiến trúc khởi tạo

Tài liệu mô tả cấu trúc của Task 001, dựa trên [SRS](SRS.md). Hệ thống dành cho khoảng 20–100 người dùng nội bộ; đây là quy mô thiết kế, chưa phải kết quả kiểm thử tải.

## Ranh giới ứng dụng

```mermaid
flowchart LR
    Browser[Trình duyệt] -->|Trang web, cổng 3000| Web[Next.js App Router]
    Browser -->|GET /api/health, cổng 3001| API[NestJS REST API]
    API --> Health[HealthModule]
```

`apps/web` chịu trách nhiệm giao diện bằng Next.js App Router, React và Tailwind CSS. Các route nằm trong `src/app`; phần kiểm tra kết nối backend là một client component dùng `fetch` của trình duyệt. Trang chủ có thể được build độc lập với trạng thái đang chạy của API. Không cần tải font từ dịch vụ bên ngoài trong quá trình build.

`apps/api` là ứng dụng NestJS riêng, chạy dưới một tiến trình backend theo kiến trúc Modular Monolith. `AppModule` kết nối các module; hiện chỉ có `HealthModule`. `main.ts` thiết lập tiền tố `/api`, CORS, cổng lắng nghe và shutdown hooks. Không có dịch vụ microservice hoặc message broker.

Frontend và backend giao tiếp qua REST JSON. Ranh giới này cho phép một ứng dụng mobile trong tương lai sử dụng cùng API mà không phụ thuộc các component React. Mobile chưa thuộc phạm vi hiện tại.

## Health endpoint

`GET /api/health` trả HTTP 200 với payload cố định:

```json
{
  "status": "ok",
  "service": "lab-management-api"
}
```

Endpoint chỉ xác nhận tiến trình API phản hồi HTTP; chưa kiểm tra database hay dịch vụ ngoài. Trình duyệt kiểm tra HTTP status và nội dung payload trước khi hiển thị trạng thái kết nối thành công. Khi lỗi mạng, timeout hoặc payload sai, component hiển thị trạng thái không kết nối được.

## Cấu hình và công cụ

| Thành phần | Cấu hình |
|---|---|
| npm workspaces | `apps/*`, `packages/*`; cài dependencies từ thư mục gốc |
| TypeScript | Strict mode ở cả frontend và backend |
| ESLint | Flat config riêng theo ứng dụng; chạy từ lệnh gốc |
| API | `API_PORT`, `WEB_ORIGIN`; đọc `apps/api/.env` bằng Node.js |
| Web | `NEXT_PUBLIC_API_URL`; đọc `apps/web/.env.local` bằng Next.js |
| Kiểm tra | Typecheck, lint, production build; smoke checks HTTP và kiểm tra trình duyệt |

Backend dùng kiểm tra cấu hình nhỏ gọn trước khi khởi động. CORS giới hạn origin theo `WEB_ORIGIN`; cơ chế này hỗ trợ trình duyệt và không thay thế xác thực hay phân quyền. `.env.example` là mẫu cấu hình local chung, không chứa credentials. `.env` tại gốc không được tự nạp vào hai ứng dụng.

Lệnh development ở gốc khởi động cả hai ứng dụng; lệnh theo workspace cho phép chạy riêng. Build output của Next.js và NestJS nằm trong các thư mục sinh tự động, được loại khỏi mã nguồn. Lockfile npm ở gốc sẽ được tạo khi cài dependencies thành công để cố định dependency tree.

## Shared packages và mở rộng

`packages/` dành cho contracts hoặc tiện ích được tái sử dụng thực sự. Hiện chưa cần package chia sẻ cho payload health hai trường. Khi có hợp đồng API dùng ở nhiều ứng dụng, có thể tạo workspace riêng với `package.json`, entry point và quy trình build/typecheck rõ ràng. Frontend không import trực tiếp mã nội bộ trong `apps/api/src`.

Khi được phê duyệt ở task tiếp theo, backend có thể bổ sung các module `auth`, `inventory`, `borrowing`, `sync`, `audit` theo SRS. Các module sẽ chia sẻ cùng ứng dụng backend và giao tiếp qua interface/service rõ ràng. Swagger/OpenAPI sẽ mô tả hợp đồng REST khi bắt đầu thiết kế API nghiệp vụ.

PostgreSQL qua Supabase và Prisma là định hướng tầng dữ liệu cho các task sau. Chưa cài Prisma, tạo schema/migration, mở kết nối database hoặc cấu hình Supabase. Theo SRS, PostgreSQL sẽ là nguồn dữ liệu nghiệp vụ chính; đồng bộ Google Sheets sẽ đi qua backend với xử lý xung đột và retry. Các cơ chế đó chưa được triển khai trong Task 001.

## Điều kiện hoàn tất Task 001

Hai ứng dụng phải chạy được tại `localhost:3000` và `localhost:3001`; API health trả đúng JSON; trình duyệt gọi được API; typecheck, lint và production build đều thành công. Các điều kiện này cần được xác nhận bằng thực thi sau khi dependencies được cài đầy đủ. Kiểm tra HTTP bằng Node.js không chứng minh riêng lẻ rằng JavaScript frontend hoặc CORS trong trình duyệt đã hoạt động.

Task 001 không nghiệm thu các tính năng nghiệp vụ hay tiêu chí AC-01…AC-14 của SRS. Những tiêu chí đó thuộc các giai đoạn triển khai và kiểm thử sau.
