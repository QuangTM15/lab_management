# AI Robotics Lab · Lab Management

Hệ thống nội bộ gồm cổng thông tin, danh mục linh kiện, tài khoản và phân quyền thành viên. Chức năng nhập kho, mượn trả và tích hợp Google Sheets sẽ được triển khai ở các phase tiếp theo.

## Chạy trên Windows

Dùng Node.js 22.20.x, npm 10 và Docker Desktop đang chạy Linux containers. Từ thư mục gốc, chạy từng lệnh PowerShell:

```powershell
npm.cmd ci
npm.cmd run accounts:setup
npm.cmd run mail:check
npm.cmd run admin:create
npm.cmd run dev
```

- `accounts:setup` khởi động PostgreSQL, áp dụng migration; giữ nguyên volume và không nạp lại dữ liệu kho. Với database local hoàn toàn mới, nếu muốn thêm dữ liệu kho mẫu, chạy thêm `npm.cmd run db:setup`.
- `admin:create` chỉ chạy một lần để tạo Admin đầu tiên. Chọn email mình kiểm soát; CLI không hiển thị mật khẩu. Không có tài khoản mặc định.
- Web: http://localhost:3000. Email gửi qua SMTP thật; kiểm tra hộp thư đến và thư rác. Trên localhost, mở liên kết trên chính máy chạy web.
- Người dùng đăng ký, xác minh email, chờ Admin phê duyệt, sau đó đăng nhập. Admin có thể phân công Manager theo khu; mọi thành viên đã đăng nhập được tra cứu kho.
- Trước khi tự hạ quyền hoặc xóa tài khoản Admin, hãy cấp quyền cho người tiếp quản, yêu cầu họ đăng nhập thành công và kiểm tra tài khoản. Admin không được thay đổi quyền hoặc xóa Admin khác.

## Email thực tế

- Cấu hình `apps/api/.env` riêng theo `.env.example`, gồm SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS và MAIL_FROM. Với Gmail, dùng mật khẩu ứng dụng, không dùng mật khẩu đăng nhập Google.
- `npm.cmd run mail:check` kiểm tra xác thực SMTP mà không gửi thư. API không tự chuyển sang SMTP giả khi thiếu cấu hình.
- Đăng ký và quên mật khẩu trả thông báo chung để bảo vệ thông tin tài khoản. Nếu chưa nhận thư xác minh, dùng trang Gửi lại thư xác minh với email và mật khẩu; kết quả gửi được báo rõ. Giới hạn 3 yêu cầu gửi/15 phút theo tài khoản và cơ chế khóa đăng nhập vẫn áp dụng.
- Sau khi Admin duyệt hoặc từ chối, hệ thống gửi email thông báo. Nếu SMTP thất bại, trạng thái duyệt vẫn được lưu. Không có cơ chế hàng đợi gửi lại tự động ở phiên bản này.
- Nhật ký kỹ thuật và API quản lý phiên vẫn được giữ phía máy chủ, không hiển thị trong giao diện thông thường.
- Không cần chạy lại migration hoặc tạo Admin với Phase 02.1 nếu Phase 02 đã thiết lập. Nếu container Mailpit cũ còn chạy thì có thể dừng hoặc xóa riêng container đó, không xóa volume database.

## Kiểm thử

```powershell
npm.cmd run test:accounts
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

Test tài khoản chỉ tạo một database tạm riêng trên PostgreSQL local và xóa chính database tạm khi kết thúc. Không dùng database kho hoặc SMTP thật. Không chạy test nếu cấu hình local chưa được khởi tạo.

## Triển khai thực tế (chưa cấu hình server)

- Cài HTTPS và reverse proxy cùng origin: web ở `/`, API ở `/api/` (Nest lắng nghe loopback). Cấu hình `WEB_ORIGIN` bằng origin HTTPS, `NEXT_PUBLIC_API_URL=/api` trước khi build web; đặt `NODE_ENV=production` lúc chạy API.
- Cấu hình `DATABASE_URL` và các biến SMTP theo `.env.example` tại `apps/api/.env`. Không đưa SMTP/DB secret lên Git hoặc vào frontend.
- Sử dụng migration `npm run db:migrate --workspace=@lab-management/api`; không dùng script tạo DB local hoặc seed mẫu đối với DB thật.
- Sử dụng PostgreSQL riêng, quyền tối thiểu, sao lưu định kỳ và thử phục hồi.
- Rate limit nguồn là bộ đếm tạm theo kết nối IP trong một tiến trình API; nếu sau reverse proxy cần cấu hình trust proxy và giới hạn ở proxy trước khi phục vụ nhiều máy. Không coi địa chỉ IP là định danh thiết bị. Khóa đăng nhập do nhập sai mật khẩu lưu trong DB, Admin mở được; khóa tài khoản do Admin thực hiện sẽ thu hồi phiên.
- Kiểm tra HTTPS, SMTP thật, phục hồi backup và security review trên server trước khi mở quyền cho thành viên thực tế.

## Cấu trúc

- `apps/web` — Next.js, React và TypeScript.
- `apps/api` — NestJS, Prisma và PostgreSQL.
- `tests/accounts.test.mjs` — test luồng tài khoản qua HTTP và database thật, cô lập dữ liệu test.
