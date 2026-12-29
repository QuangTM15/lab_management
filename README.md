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

## Module 5 — Dữ liệu và báo cáo

Áp dụng migration mới bằng `npm run accounts:setup` (không chạy seed lại trên kho đang sử dụng).
Menu **Kho linh kiện → Dữ liệu & báo cáo**:

- Admin và Manager: nhập file `.xlsx` theo mẫu Lab (tối đa 2 MB, 1.000 dòng thực tế mỗi khu). Chọn khu được phân công; kiểm tra và chỉnh các dòng rồi xác nhận. Các tab có tiêu đề tại hàng 4. Không nhập tab tổng quan hoặc nhật ký; bỏ qua dòng ghi [Ví dụ]. Không nhập công thức ở cột dữ liệu nghiệp vụ; công thức sẵn có ở cột ghi chú chỉ lấy kết quả văn bản đã lưu (không chạy công thức).
- Nhập kho là **bổ sung**, không ghi đè số lượng hoặc thông tin của linh kiện hiện có. Số lượng trống là chưa kiểm kê; với tồn kho chưa kiểm kê cần kiểm kê trước khi cộng thêm. Bản ghi đã lưu trữ có thể được khôi phục và nhập thêm trong cùng thao tác. Nội dung tab đã được nhập thành công không thể nhập lại vào cùng khu, kể cả những dòng đã bỏ qua; tạo một file chỉ chứa các dòng bổ sung còn lại khi cần.
- Admin: xuất Excel kho hiện hành và báo cáo hoạt động theo khoảng ngày, loại hoạt động. Báo cáo không xuất mật khẩu, token hay dữ liệu phiên. File xuất không phải file sao lưu database; nhập lại file xuất là thao tác cộng kho.
- Admin: cấu hình một Google Sheet đích và chủ động bấm **Đồng bộ ngay**. Dữ liệu web thay thế vùng dữ liệu từ hàng 5 ở 5 tab kho và tab nhật ký, không chỉnh tab tổng quan, tiêu đề hay định dạng. Không tải thay đổi từ Google Sheets về web. Thay đổi kho phát sinh sau khi chụp dữ liệu sẽ được đưa vào lần đồng bộ sau.

### Kết nối Google Sheets

1. Tạo Google Cloud project, bật Google Sheets API; tạo service account và lấy khóa JSON (nếu chính sách tổ chức cho phép).
2. Đặt file tại `apps/api/secrets/service-account.json` (đã nằm trong gitignore). Trong **apps/api/.env** thêm đường dẫn tuyệt đối, ví dụ:

   ```dotenv
   GOOGLE_SERVICE_ACCOUNT_FILE=D:/lab_management/apps/api/secrets/service-account.json
   ```

3. Mở bản sao Google Sheets thử nghiệm. Nếu đang mở dưới định dạng Excel, chọn **File → Save as Google Sheets** để tạo bảng tính gốc; dùng đường dẫn mới. Chia sẻ riêng bảng cho email service account ở quyền Editor; không chia sẻ công khai vì có tên người mượn/duyệt. Giữ nguyên các tên tab và tiêu đề hàng 4 theo mẫu.
4. Khởi động lại API. Đăng nhập Admin, mở Google Sheets trong trang Dữ liệu & báo cáo, dán link, kiểm tra và lưu. Chỉ khi bấm xác nhận đồng bộ mới ghi dữ liệu.
5. Không đưa file JSON, private key hoặc file .env thật lên GitHub. Khi chưa có service account, nhập Excel và xuất báo cáo vẫn hoạt động bình thường.

Kiểm tra code: `npm run lint`, `npm run typecheck`, `npm run build`. Kiểm tra riêng đọc/ghi Excel: `npm run test:data`.


## Kiểm tra bảo mật trước khi mở Beta

- Không chặn F12. Mọi nội dung gửi đến trình duyệt đều có thể xem được. API phải xác thực phiên và kiểm tra quyền ở server; trình duyệt không nhận password hash, SMTP password, khóa Google hoặc credential DB.
- Mật khẩu đã được băm Argon2id với salt riêng (19 MiB, 2 vòng, 1 luồng); token phiên/reset/xác minh lưu hash SHA-256. Không lưu mật khẩu có thể giải mã. Khuyến nghị mật khẩu dài và duy nhất, tối thiểu theo quy tắc hiện có.
- Production: đặt HTTPS cùng origin, NEXT_PUBLIC_API_URL=/api trước build; reverse proxy chuyển /api/* tới Nest, không bỏ tiền tố. API_HOST mặc định 127.0.0.1; môi trường container có thể cần 0.0.0.0, nhưng chỉ expose qua proxy được kiểm soát. TRUST_PROXY mặc định rỗng; chỉ đặt loopback hoặc địa chỉ/CIDR chính xác của proxy được tin cậy. Proxy phải xóa/ghi đè X-Forwarded-For nếu nhận từ internet. Không mở cổng PostgreSQL công khai.
- CSP production có nonce riêng theo request; CSP dev nới lỏng để Hot Reload. Không công khai source map, truyền session qua cookie HttpOnly, Secure (HTTPS), SameSite=Strict. Nếu deploy khác origin, cần kiểm thử cookie và điều chỉnh kiến trúc, không tắt bảo mật cookie để làm cho đăng nhập chạy.
- Rate limit và giới hạn tài nguyên là theo tiến trình, phù hợp Beta một instance; cần thêm giới hạn ở hosting/reverse proxy và bộ đếm dùng chung nếu chạy nhiều instance. Khóa tài khoản tạm do nhiều lần sai mật khẩu có thể bị lạm dụng để gây gián đoạn đăng nhập; giữ ít nhất hai Admin và phương án khôi phục.
- Định dạng Google Sheets có nhật ký mượn trả (tên người mượn, mục đích). Chỉ chia sẻ file cho người có quyền nội bộ; không bật anyone-with-link. Service account chỉ được cấp Editor cho file cần đồng bộ. Lưu JSON key ngoài source hoặc trong secrets/, không đưa lên GitHub; thay key ngay nếu nghi ngờ lộ.
- Sao lưu và thử phục hồi DB; không chạy seed/reset/truncate trên DB thực. Kiểm tra secrets trong lịch sử Git và chạy npm audit --omit=dev trước khi deploy. Không bao giờ gửi giá trị .env qua chat.
- Khi người duyệt còn quyền, chỉ người đó được bàn giao/nhận trả hoặc hủy thay người mượn. Admin có thể xử lý phiếu bị bỏ lại khi người duyệt không còn hoạt động hoặc mất quyền khu vực; sự kiện ghi rõ người thực hiện và lý do xử lý thay. Tài khoản đã được duyệt không tự chuyển đối tượng Sinh viên/Giảng viên.
- Kiểm thử nhanh: npm run build, node --test tests/security.test.mjs tests/data.test.mjs, npm run test:accounts (chỉ PostgreSQL local test). Kiểm thử thủ công trên HTTPS: đăng nhập/đăng xuất, reset, quyền theo khu, duyệt/nhận trả, upload Excel, đồng bộ bản sao Google Sheets, xuất báo cáo Admin.
- Đây là rà soát code và kiểm thử hồi quy, không phải chứng nhận kiểm thử xâm nhập production. Cần kiểm tra cấu hình host, TLS, backup và quyền Google thực tế khi triển khai.
