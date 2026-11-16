# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)

## AI Robotics Lab — Hệ thống quản lý kho linh kiện và thiết bị

**Mã tài liệu:** AIRL-SRS-INV-001  
**Phiên bản:** 0.1 — Bản dự thảo xin ý kiến  
**Ngày:** 16/11/2026  
**Đơn vị áp dụng:** AI Robotics Lab — nội bộ trường đại học  
**Quy mô thiết kế:** khoảng 20 thành viên hiện tại, dự phòng 100 tài khoản  
**Phạm vi triển khai:** Web application; mobile app chưa thuộc phiên bản này  
**Trạng thái:** Chưa phê duyệt nghiệp vụ bởi giảng viên/phòng Lab

> **Lưu ý:** Tài liệu này là yêu cầu đề xuất, chưa phải quy định đã được Lab phê duyệt. Phần “Hiện trạng” dựa trên file *Quan_Ly_Kho_Linh_Kien_Lab.xlsx* được cung cấp. Các quyết định mới phản ánh trao đổi về sản phẩm demo và cần được xác nhận trước khi đưa vào vận hành thật.

## 1. Mục đích và phạm vi

### 1.1. Mục tiêu

Xây dựng một website nội bộ cho phép thành viên AI Robotics Lab tra cứu toàn bộ linh kiện, kiểm tra số lượng/tình trạng; đăng ký mượn; người có quyền duyệt và xác nhận bàn giao; khi trả chỉ cần người có quyền ghi nhận số lượng, tình trạng (đủ, thiếu, hỏng) và hoàn tất/đánh dấu chờ xử lý. Nhân sự quản lý kho có thể bổ sung, sửa và kiểm kê linh kiện. Dữ liệu hiển thị cho các phiên đăng nhập khác được cập nhật gần như ngay lập tức; hệ thống có cơ chế đồng bộ hai chiều có kiểm soát với Google Sheets.

Bản V0.1 phải đủ nhỏ để trình diễn với giảng viên, nhưng cấu trúc mã nguồn và database phải cho phép phát triển thành hệ thống quản lý phòng Lab rộng hơn.

### 1.2. Đối tượng sử dụng

- **Admin:** giảng viên/trưởng Lab hoặc người được chỉ định quản trị.
- **Inventory Manager (Người nhập liệu):** cập nhật kho, xác nhận giao nhận và có thể phê duyệt trong phạm vi được giao.
- **Member (Thành viên):** xem toàn bộ kho, gửi yêu cầu mượn, theo dõi phiếu của chính mình.

### 1.3. Trong phạm vi V0.1

1. Đăng nhập, hồ sơ thành viên và duyệt cấp quyền truy cập.
2. Tra cứu kho linh kiện/thiết bị, lọc theo khu vực, loại và trạng thái.
3. Thêm/sửa danh mục, nhập/xuất/điều chỉnh số lượng bởi người có quyền.
4. Đăng ký mượn → phê duyệt → bàn giao → xác nhận trả trực tiếp bởi người quản lý, có ghi chú thiếu/hỏng.
5. Lịch sử giao dịch kho và phiếu mượn; nhật ký thao tác quan trọng.
6. Cập nhật giao diện đa phiên sau thay đổi database.
7. Import dữ liệu ban đầu từ bảng tính; thử nghiệm đồng bộ Google Sheets hai chiều **trên một bản sao/bảng được phép chỉnh sửa**, có phát hiện xung đột.
8. Dashboard đơn giản và đường link web demo truy cập được theo quyền.

### 1.4. Ngoài phạm vi V0.1

Mobile native, QR/RFID, email thông báo tự động, thông báo quá hạn đa kênh, quản lý thiết bị theo serial cho từng chiếc, nhiều phòng Lab/đa tổ chức, kế toán/giá trị tài sản, tích hợp camera, AI, quản lý dự án và chức năng thu tiền/phạt. Các mục này có thể là backlog sau demo.

## 2. Căn cứ hiện trạng (AS-IS)

File nguồn có các sheet `00_TongQuan_LienHe`, `Khu_A_CoBan_MienPhi`, `Khu_B_Module_ThanhVien`, `Khu_C_DuAn_NghienCuu`, `Khu_D_ThietBi_DacBiet`, `Dung_Cu_Thiet_Bi`, `Nhat_Ky_Muon_Tra`.

- **Khu A:** linh kiện phổ thông, tự do lấy dùng theo quy định hiện tại; không bắt buộc mượn/trả.
- **Khu B:** module/kit cho thành viên Lab; việc lấy thiết bị cần liên hệ người phụ trách.
- **Khu C:** linh kiện hiếm phục vụ nghiên cứu/dự án, được giữ ở khu có khóa.
- **Khu D:** robot/thiết bị đặc biệt, do trưởng Lab kiểm soát.
- **Dụng cụ/thiết bị:** dùng tại chỗ; nếu mượn mang ra ngoài phải ghi sổ.
- **Nhật ký mượn trả:** đang dự kiến ghi ngày mượn, người mượn, mã linh kiện, số lượng, người duyệt, hạn trả, ngày trả và ghi chú tình trạng.

Các sheet chứa dòng gắn nhãn `[Ví dụ]`; một số dòng thật, nhất là Khu B, chưa đủ mã, số lượng, vị trí hoặc tình trạng. **Không nhập các ví dụ thành tồn kho thực, không tự động coi ô số lượng trống là 0.** Cần bước đối chiếu/kiểm kê trước khi dùng làm số liệu chính thức.

Mọi thành viên được **xem** thông tin các khu; khả năng **được duyệt lấy đồ** vẫn tuân theo quy định từng khu và quyền người phê duyệt, không đồng nghĩa ai cũng có quyền tự lấy.

## 3. Mô hình phân quyền

| Hành động | Admin | Inventory Manager | Member |
|---|:---:|:---:|:---:|
| Xem, tìm kiếm tất cả khu và thiết bị | Có | Có | Có |
| Gửi yêu cầu mượn và xem phiếu của mình | Có | Có | Có |
| Thêm/sửa thông tin danh mục | Có | Có | Không |
| Nhập kho/kiểm kê/điều chỉnh tồn | Có | Có | Không |
| Phê duyệt yêu cầu mượn | Có | Khi được ủy quyền theo khu | Không |
| Xác nhận bàn giao / trả thiết bị | Có | Trong khu được giao | Không |
| Quản lý role, duyệt tài khoản | Có | Không | Không |
| Xem nhật ký toàn hệ thống | Có | Trong phạm vi được giao | Không |

**Quy tắc RBAC:** quyền được kiểm tra tại server và database, không chỉ bằng ẩn/hiện nút. Người quản lý dữ liệu **không đương nhiên có quyền duyệt Khu C/D**. Danh sách người được giao quyền duyệt theo khu phải cấu hình được; tài liệu không cố định tên cá nhân.

### 3.1. Hồ sơ người dùng

Thông tin bắt buộc: họ tên, email, mã sinh viên/mã nhân sự, trạng thái tài khoản. Thông tin tùy chọn: số điện thoại, nhóm/dự án. Role và quyền theo khu được Admin gán. Mỗi người có ID nội bộ bất biến; mã sinh viên phải duy nhất trong phạm vi áp dụng nếu Lab xác nhận quy định này. Không dùng mã sinh viên làm khóa chính.

Tài khoản chỉ sử dụng chức năng nội bộ sau khi được Admin cho phép. Người dùng không được tra cứu thông tin cá nhân/phiếu mượn riêng tư của người khác, trừ vai trò có thẩm quyền xử lý.

## 4. Thuật ngữ và quy tắc nghiệp vụ

### 4.1. Phân loại nghiệp vụ

- **BORROWABLE (được mượn):** board, cảm biến, kit, robot, dụng cụ… có kỳ vọng hoàn trả.
- **CONSUMABLE (tiêu hao):** điện trở, tụ, dây nối… xuất sử dụng, không mặc định phải trả; nếu còn dư thì người có quyền có thể nhập lại.
- **Khu vực:** A/B/C/D và nhóm dụng cụ; thông tin khu để lọc, quy định quyền sử dụng và giao nhận.

Khu A được tiếp tục dùng tự do theo quy định hiện tại; khi cần có thể nhập số liệu tiêu hao/kiểm kê tổng hợp mà không bắt mọi người gửi yêu cầu. Những món có tính chất mượn ở khu khác phải tạo phiếu mượn theo quy trình.

### 4.2. Quy tắc tồn kho

1. Hệ thống phân biệt **sẵn có**, **được giữ chỗ chờ bàn giao**, **đang mượn** và **hỏng/không sẵn sàng**. Số lượng chưa kiểm kê là **không xác định**, không phải 0.
2. Chỉ số lượng sẵn có được dùng để duyệt và bàn giao phiếu mới. Khi phê duyệt, hệ thống giữ chỗ để tránh hai phiếu được duyệt vượt số lượng.
3. Bàn giao thành công chuyển số lượng từ giữ chỗ sang đang mượn. Phiếu đang chờ duyệt không trừ tồn.
4. Trả tốt: cộng về số lượng sẵn có. Trả hỏng: ghi nhận hàng hỏng, **không** cộng vào sẵn có. Trả thiếu: vẫn ghi số lượng chưa thu hồi; người có quyền quyết định tiếp tục theo dõi hoặc chốt thiếu/mất.
5. Mọi điều chỉnh số lượng phải có giao dịch và người thực hiện/lý do; không chỉ sửa thẳng con số mà mất lịch sử.
6. Không cho số lượng âm và không cho một phiếu trả nhiều hơn số còn đang mượn.
7. Để xử lý sai lệch vật lý do tự ý lấy, Admin/Manager được ghi nhận một **phiếu điều chỉnh kiểm kê**, có lý do bắt buộc.

### 4.3. Mã linh kiện

Mỗi loại linh kiện có UUID nội bộ không đổi và một `display_code` duy nhất để nhìn/tra cứu. Mã cũ từ Sheet được giữ lại nếu hợp lệ; dòng thiếu mã được sinh mã theo quy tắc đã thống nhất. Mã hiển thị không phụ thuộc STT và không tái sử dụng sau khi vô hiệu hóa một bản ghi. Quy chuẩn **tên linh kiện** trong sheet `00_TongQuan_LienHe` được dùng để gợi ý cách nhập tên, không tự động thay đổi tên gốc không có xác nhận.

## 5. Yêu cầu chức năng (Functional Requirements)

**Mức ưu tiên:** MUST = phải có trong V0.1; SHOULD = mong muốn nếu kịp demo; LATER = hậu demo.

### 5.1. Tài khoản & phân quyền

| ID | Ưu tiên | Yêu cầu |
|---|---|---|
| FR-AUTH-01 | MUST | Người dùng đăng nhập, đăng xuất và quản lý phiên hợp lệ. |
| FR-AUTH-02 | MUST | Tài khoản có họ tên, email, mã SV/nhân sự, role và trạng thái duyệt. |
| FR-AUTH-03 | MUST | Admin duyệt/vô hiệu hóa tài khoản, gán role và quyền phê duyệt theo khu. |
| FR-AUTH-04 | MUST | API/database kiểm tra quyền với mọi thao tác ghi và truy cập thông tin nhạy cảm. |
| FR-AUTH-05 | SHOULD | Tìm kiếm thành viên theo mã SV, tên hoặc email trong giao diện có thẩm quyền. |

### 5.2. Danh mục & kho

| ID | Ưu tiên | Yêu cầu |
|---|---|---|
| FR-INV-01 | MUST | Mọi tài khoản được duyệt xem và tìm kiếm mọi khu A/B/C/D và dụng cụ. |
| FR-INV-02 | MUST | Lọc theo khu, tên/mã, nhóm, loại BORROWABLE/CONSUMABLE, tình trạng và khả dụng. |
| FR-INV-03 | MUST | Admin/Manager thêm, sửa, vô hiệu hóa bản ghi; không xóa cứng bản ghi đã có lịch sử. |
| FR-INV-04 | MUST | Lưu tên, mã, khu, nhóm, mô tả/thông số, vị trí, đơn vị, tình trạng, số lượng, link tài liệu và ghi chú theo dữ liệu nguồn phù hợp. |
| FR-INV-05 | MUST | Tự sinh mã nếu chưa có; chặn trùng mã; lưu mã gốc khi import. |
| FR-INV-06 | MUST | Nhập kho, xuất sử dụng, kiểm kê và ghi giao dịch điều chỉnh kèm lý do. |
| FR-INV-07 | MUST | Hỗ trợ giá trị số lượng “chưa kiểm kê” trong dữ liệu nhập ban đầu và không cho mượn khi chưa xác nhận tồn. |
| FR-INV-08 | SHOULD | Import từ file nguồn/bảng tính sau khi xem trước, phát hiện dòng ví dụ/trùng/lỗi và yêu cầu xác nhận. |
| FR-INV-09 | SHOULD | Dashboard tổng quan số lượng loại, số phiếu đang mượn, hàng sắp hết và thay đổi mới nhất. |

### 5.3. Mượn – duyệt – bàn giao – xác nhận trả

| ID | Ưu tiên | Yêu cầu |
|---|---|---|
| FR-BOR-01 | MUST | Member tạo phiếu mượn gồm một hoặc nhiều mặt hàng, số lượng, mục đích, hạn trả dự kiến. |
| FR-BOR-02 | MUST | Hệ thống từ chối yêu cầu có số lượng không hợp lệ; cảnh báo chưa kiểm kê/không đủ hàng. |
| FR-BOR-03 | MUST | Người có quyền theo khu phê duyệt hoặc từ chối; lưu người và thời điểm duyệt. |
| FR-BOR-04 | MUST | Khi phê duyệt thành công, giữ chỗ số lượng; không cho duyệt quá số sẵn có. |
| FR-BOR-05 | MUST | Người có quyền xác nhận **đã bàn giao**; chỉ lúc đó phiếu sang `BORROWED`. |
| FR-BOR-06 | MUST | Thành viên xem trạng thái các phiếu của bản thân. |
| FR-BOR-07 | MUST | **Không có yêu cầu/đăng ký trả của Member.** Người được phân quyền mở phiếu đang mượn và chọn “Xác nhận trả”. |
| FR-BOR-08 | MUST | Khi xác nhận trả, nhập số lượng trả tốt, số lượng trả hỏng, ghi chú và số lượng thiếu còn lại do hệ thống tính. |
| FR-BOR-09 | MUST | Cho phép trả nhiều lần; ghi từng lượt trả riêng; không vượt số lượng đang mượn. |
| FR-BOR-10 | MUST | Khi thiếu: người quản lý chọn “còn chờ trả” hoặc “chốt chênh lệch/mất”, có lý do. Không đánh dấu “trả đủ” giả. |
| FR-BOR-11 | MUST | Khi hỏng: giữ hồ sơ hư hỏng, không tăng tồn tốt; có thể chốt phiếu nếu không còn nghĩa vụ giao trả. |
| FR-BOR-12 | MUST | Hủy/từ chối phiếu chưa bàn giao sẽ giải phóng số lượng đã giữ chỗ. |
| FR-BOR-13 | SHOULD | Lọc phiếu theo người mượn, trạng thái, khu, hạn trả và phiếu quá hạn. |

### 5.4. Đồng bộ Google Sheets & realtime

| ID | Ưu tiên | Yêu cầu |
|---|---|---|
| FR-SYNC-01 | MUST | PostgreSQL là nguồn dữ liệu nghiệp vụ chính; cập nhật qua web được kiểm tra và lưu trước khi gửi đến Sheets. |
| FR-SYNC-02 | MUST | Web → Sheets: đồng bộ thêm/sửa trường được hỗ trợ, có hàng đợi thử lại khi lỗi. |
| FR-SYNC-03 | MUST | Sheets → Web: đọc thay đổi từ **bảng/tab được cho phép**, xác thực dữ liệu rồi ghi qua nghiệp vụ backend. |
| FR-SYNC-04 | MUST | Mỗi dòng Sheet được ánh xạ bằng ID ổn định, không theo vị trí dòng/STT; phát hiện chèn/sắp xếp dòng. |
| FR-SYNC-05 | MUST | Nếu cùng bản ghi bị sửa từ hai phía sau lần đồng bộ thành công, ghi nhận `CONFLICT`, không tự ghi đè. |
| FR-SYNC-06 | MUST | Theo dõi `PENDING`, `SYNCED`, `FAILED`, `CONFLICT`, lần thử gần nhất và lỗi; cho phép người có quyền thử lại. |
| FR-SYNC-07 | MUST | Không lặp vô hạn khi chính hệ thống ghi dữ liệu sang Sheet rồi đọc lại. |
| FR-SYNC-08 | MUST | Bản demo chỉ đồng bộ hai chiều các **trường danh mục/tồn kho được cho phép**, không cho sửa trực tiếp trạng thái phê duyệt, bàn giao, giao dịch mượn trả bằng tay trên Sheet. |
| FR-SYNC-09 | MUST | Các phiên web đang mở thấy thay đổi tồn kho sau khi PostgreSQL cập nhật mà không phải tải lại trang. |
| FR-SYNC-10 | SHOULD | Có nút “Đồng bộ ngay”; đồng bộ chiều Sheets → Web theo chu kỳ cấu hình, mục tiêu 1–5 phút (không cam kết tức thời). |

**Chính sách Sheet cho demo:** dùng bản sao của Google Sheet được Lab cho phép hoặc tab `WEB_INVENTORY` riêng. Các trường có thể sửa hai chiều: tên, mô tả, phân loại, vị trí, ghi chú và điều chỉnh số lượng với lý do/quy tắc được xác nhận. Sheet gốc không bị ghi đè cho tới khi Lab phê duyệt. Thay đổi số lượng trực tiếp trên Sheet được ghi nhận như **điều chỉnh kho**, không được hiểu nhầm là phiếu mượn/bàn giao. Nếu không truy xuất được danh tính người sửa qua cơ chế tích hợp, nhật ký phải ghi rõ nguồn là `Google Sheets integration`, **không bịa tên người sửa**.

### 5.5. Nhật ký và báo cáo

| ID | Ưu tiên | Yêu cầu |
|---|---|---|
| FR-AUD-01 | MUST | Lưu ai/tác nhân nào thực hiện, loại thao tác, đối tượng, thời điểm, thay đổi chính và lý do nếu cần. |
| FR-AUD-02 | MUST | Admin xem nhật ký toàn hệ thống; Manager xem trong phạm vi; Member chỉ xem phiếu của mình. |
| FR-AUD-03 | MUST | Truy vết được sự khác biệt giữa sửa danh mục, nhập/xuất kho, mượn/trả và đồng bộ Sheets. |
| FR-AUD-04 | SHOULD | Xuất danh sách linh kiện/phiếu mượn ra CSV để đối chiếu. |

## 6. Luồng sử dụng chính (Use Cases)

### UC-01 — Tra cứu linh kiện

**Actor:** Member/Manager/Admin.  
**Tiền điều kiện:** tài khoản đã được duyệt.  
**Luồng chính:** vào trang Kho → tìm theo tên hoặc mã → lọc khu/loại → mở chi tiết → xem số lượng sẵn có, tình trạng, vị trí, datasheet và quy định mượn.  
**Kết quả:** dữ liệu được xem; không thay đổi tồn kho.

### UC-02 — Tạo yêu cầu mượn

**Actor:** Member.  
**Tiền điều kiện:** tài khoản hợp lệ; ít nhất một món `BORROWABLE`, số lượng đã kiểm kê.  
**Luồng chính:** chọn món và số lượng → nhập mục đích/hạn trả → gửi → hệ thống lưu `PENDING_APPROVAL`.  
**Ngoại lệ:** số lượng không hợp lệ/hết hàng → không cho tạo yêu cầu hợp lệ; hàng Khu C/D vẫn có thể **gửi yêu cầu** nhưng phải chờ đúng người có quyền duyệt.

### UC-03 — Duyệt và bàn giao

**Actor:** Admin hoặc Manager có quyền theo khu.  
**Luồng chính:** xem phiếu → phê duyệt (giữ chỗ) hoặc từ chối → khi bàn giao thực tế, xác nhận số lượng giao → cập nhật trạng thái `BORROWED` và giao dịch kho.  
**Ngoại lệ:** kho thay đổi làm không đủ số lượng → không cho duyệt/bàn giao vượt lượng sẵn có; ghi lỗi rõ ràng.

### UC-04 — Xác nhận trả trực tiếp

**Actor:** Admin/Manager được phân quyền.  
**Luồng chính:** người mượn mang đồ đến → người quản lý mở phiếu đang mượn → nhấn “Xác nhận trả” → nhập **trả tốt**, **trả hỏng**, ghi chú → hệ thống tính **chưa trả** → lưu sự kiện trả và cập nhật tồn kho.  
**Kết quả:** nếu còn thiếu và chờ trả tiếp: `PARTIALLY_RETURNED`; nếu đã đối soát đủ, hoặc chốt hỏng/mất có lý do: `CLOSED` với phân loại kết quả rõ ràng (đủ / có hỏng / có thiếu). **Member không phải đăng ký trả.**

### UC-05 — Thay đổi tồn kho từ Google Sheets

**Actor:** Người có quyền sửa Sheet, dịch vụ tích hợp.  
**Luồng chính:** sửa trường được cho phép trên Sheet thử nghiệm → bộ đồng bộ phát hiện khác biệt → đối chiếu phiên bản/bản chụp lần đồng bộ trước → kiểm tra hợp lệ → lưu giao dịch vào PostgreSQL → các phiên web nhận thay đổi → Sheet được xác nhận đồng bộ.  
**Ngoại lệ:** thay đổi cạnh tranh/lỗi định dạng/thiếu quyền API → giữ dữ liệu nguồn, đánh dấu `CONFLICT`/`FAILED`, không xóa hoặc ghi đè âm thầm.

## 7. Trạng thái nghiệp vụ

### 7.1. Phiếu mượn

`PENDING_APPROVAL` → `APPROVED` → `BORROWED` → `PARTIALLY_RETURNED` (nếu trả từng phần) → `CLOSED`.

Nhánh bổ sung: `PENDING_APPROVAL` → `REJECTED` hoặc `CANCELLED`; `APPROVED` → `CANCELLED` nếu chưa bàn giao và đã hoàn lại giữ chỗ.

Khi `CLOSED`, phải có `close_reason`: `RETURNED_FULL`, `RETURNED_WITH_DAMAGE`, `CLOSED_WITH_SHORTAGE` hoặc giá trị nghiệp vụ phù hợp. Trạng thái đóng phiếu **không tự khẳng định số lượng đã trả đủ**.

### 7.2. Đồng bộ

`PENDING` → `SYNCED`; khi gặp lỗi chuyển `FAILED`, có thể thử lại; khi xung đột chuyển `CONFLICT` và cần thao tác xử lý riêng. Không tuyên bố “đồng bộ thành công” trước khi có xác nhận thực tế.

## 8. Mô hình dữ liệu mức logic (chưa phải SQL schema)

| Thực thể/bảng dự kiến | Mục đích |
|---|---|
| `profiles` | Thông tin thành viên, role, trạng thái duyệt |
| `zones` | Khu A/B/C/D, dụng cụ, quy định chung |
| `zone_permissions` | Phân công người được duyệt/bàn giao theo khu |
| `categories` | Nhóm linh kiện |
| `inventory_items` | Danh mục, UUID, mã hiển thị, thuộc tính và loại quản lý |
| `inventory_movements` | Sổ cái biến động số lượng, không sửa/xóa âm thầm |
| `borrow_requests` | Thông tin chung phiếu mượn, người mượn, trạng thái |
| `borrow_request_items` | Các dòng linh kiện, số lượng xin mượn/duyệt/bàn giao |
| `return_events` | Mỗi lần xác nhận trả, người tiếp nhận, thời gian, ghi chú |
| `return_event_items` | Số trả tốt, trả hỏng, chênh lệch theo món trong một lượt trả |
| `sheet_sync_mappings` | Ánh xạ UUID ↔ ID dòng/tab Google Sheet, phiên bản và snapshot |
| `sheet_sync_jobs` | Lần đồng bộ, trạng thái, lỗi và retry |
| `audit_logs` | Nhật ký hành động và thay đổi quan trọng |

Thiết kế database chi tiết/ERD sẽ được duyệt sau SRS. Các quy tắc cập nhật tồn, giữ chỗ, bàn giao và trả phải nằm trong **transaction** để không phát sinh hai giao dịch đồng thời làm âm kho. Dữ liệu cá nhân, khóa API và thông tin xác thực phải tách khỏi danh mục được xem công khai trong nội bộ.

## 9. Yêu cầu phi chức năng (Non-functional Requirements)

| ID | Yêu cầu và tiêu chí kiểm tra đề xuất |
|---|---|
| NFR-01 — Quy mô | Đáp ứng khoảng 100 tài khoản; kiểm thử tối thiểu 20 phiên hoạt động đồng thời trong các luồng demo. Đây là **mục tiêu thiết kế**, không phải kết quả đo đã chứng nhận. |
| NFR-02 — Hiệu năng | Trong môi trường thử nghiệm có mạng bình thường, mục tiêu 95% yêu cầu tra cứu danh sách phản hồi trong 2 giây với bộ dữ liệu thí điểm; đo lại khi triển khai thật. |
| NFR-03 — Realtime | Sau giao dịch database thành công, các phiên web đang trực tuyến cập nhật trong vài giây; khi mất kết nối, tải lại sẽ lấy trạng thái chính xác từ server. |
| NFR-04 — Bảo mật | HTTPS; kiểm tra phiên và quyền ở backend, cấu hình quyền database phù hợp; không lộ service key hoặc token Google trên frontend. |
| NFR-05 — Tính nhất quán | Không âm kho, không duyệt vượt tồn, không ghi trùng giao dịch khi retry (idempotency). |
| NFR-06 — Khả năng phục hồi | Có cơ chế sao lưu, kiểm thử khôi phục trước khi chạy chính thức; theo dõi lỗi và thời điểm đồng bộ gần nhất. |
| NFR-07 — Trải nghiệm | Giao diện tiếng Việt, dùng tốt trên máy tính và trình duyệt điện thoại; thao tác mượn và xác nhận trả dễ tìm. |
| NFR-08 — Bảo trì | TypeScript, tách module, migration database có phiên bản, log có cấu trúc; unit/integration tests cho nghiệp vụ then chốt. |
| NFR-09 — Vận hành | Có môi trường demo riêng, dữ liệu mẫu riêng; không ghi trực tiếp vào bảng thật khi chưa được duyệt. |
| NFR-10 — Riêng tư | Chỉ thu thập dữ liệu cần cho nghiệp vụ, giới hạn ai xem thông tin thành viên, thiết lập thời hạn lưu trữ theo quy định nhà trường khi vận hành chính thức. |

## 10. Giải pháp kỹ thuật sơ bộ (đề xuất, chưa khóa)

- **Frontend/Backend web:** Next.js + React + TypeScript; giao diện Tailwind CSS + thư viện UI nhất quán.
- **Database:** PostgreSQL (có thể dùng Supabase); database chính, không dùng Google Sheets làm nguồn dữ liệu chân lý.
- **Auth:** Supabase Auth hoặc phương án tương đương; phân quyền rõ ở server/database.
- **Realtime:** kênh lắng nghe thay đổi của database để làm mới giao diện.
- **Google Sheets:** Google Sheets API qua dịch vụ backend, job định kỳ hoặc trigger hỗ trợ; bộ đồng bộ độc lập với module kho.
- **Kiến trúc:** Modular Monolith; các module auth, inventory, borrowing, sync, audit; API dùng chung có thể phục vụ mobile sau này.
- **Triển khai demo:** dịch vụ web hosting + database hosting phù hợp. Chưa cần mua tên miền; có thể xin subdomain của trường khi được phê duyệt.

**Không giả định Google Sheets đồng bộ hai chiều theo thời gian thực tuyệt đối.** Web cập nhật gần realtime từ PostgreSQL; chiều Sheet → DB có độ trễ theo chu kỳ/trigger, lỗi mạng và giới hạn API. Vì Sheet không có transaction chung với PostgreSQL, hệ thống dùng đồng bộ cuối cùng có kiểm soát (eventual consistency), idempotency, retry và xử lý xung đột.

## 11. Màn hình dự kiến

1. **Đăng nhập / chờ Admin duyệt tài khoản.**
2. **Dashboard:** tổng quan kho, cảnh báo hết hàng, phiếu đang mượn, đồng bộ.
3. **Kho linh kiện:** tra cứu/lọc; xem chi tiết; với Manager có nút thêm/sửa/điều chỉnh.
4. **Phiếu mượn của tôi:** tạo yêu cầu, trạng thái và lịch sử.
5. **Quản lý mượn trả:** hàng chờ duyệt, xác nhận bàn giao, modal “Xác nhận trả” có số tốt/hỏng/thiếu và ghi chú.
6. **Quản trị:** thành viên/role/quyền theo khu, nhật ký, tình trạng Google Sheets.

Với V0.1, các mục có thể được tổ chức thành số lượng trang điều hướng ít hơn; không bắt buộc mỗi tính năng có một trang độc lập.

## 12. Tiêu chí nghiệm thu demo (Acceptance Criteria)

| ID | Kịch bản | Kết quả đạt |
|---|---|---|
| AC-01 | Member đăng nhập | Xem được tất cả khu; không thấy/không dùng được API quản lý kho. |
| AC-02 | Admin thêm một linh kiện chưa có mã | Hệ thống cấp mã duy nhất; Member tìm kiếm được. |
| AC-03 | Import một dòng có số lượng để trống | Hiển thị “Chưa kiểm kê”, không tự đổi thành 0 hoặc cho mượn. |
| AC-04 | Member đăng ký mượn 2 kit còn hàng | Phiếu ở `PENDING_APPROVAL`; tồn chưa bị trừ/giữ chỗ. |
| AC-05 | Manager có quyền duyệt rồi bàn giao | Phiếu từ `APPROVED` sang `BORROWED`; lượng sẵn có/giữ chỗ/đang mượn đúng. |
| AC-06 | Người không có quyền duyệt cố gọi API | Bị từ chối; database không thay đổi. |
| AC-07 | Mượn 5 cảm biến, trả 3 tốt + 1 hỏng | Ghi nhận 1 còn thiếu, 3 về kho tốt, 1 về kho hỏng, lưu người và ghi chú. |
| AC-08 | Người quản lý chốt một phiếu thiếu thiết bị | Phiếu đóng với lý do thiếu/mất; không được biểu diễn như đã trả đủ. |
| AC-09 | Hai người thao tác cùng lúc trên số lượng ít | Không phát sinh số lượng âm hoặc phê duyệt vượt tồn. |
| AC-10 | Thao tác từ Web | Database và Sheet thử nghiệm phản ánh thay đổi; hiển thị trạng thái đồng bộ đúng. |
| AC-11 | Sửa trường được phép từ Sheet | Database và Web thay đổi sau một chu kỳ đồng bộ; có nguồn thay đổi. |
| AC-12 | Cùng món bị sửa ở Web và Sheet | Sinh xung đột; không âm thầm ghi đè; Admin có thể xử lý. |
| AC-13 | Google Sheets tạm mất kết nối | Giao dịch web đã lưu không mất; job báo lỗi và thử lại thành công khi kết nối phục hồi. |
| AC-14 | Manager điều chỉnh tồn do kiểm kê | Có lý do, người thực hiện và lịch sử trước/sau. |

## 13. Kế hoạch xây dựng bản demo theo thứ tự

**P0 — Tài liệu:** duyệt SRS → chốt ERD, quyền theo khu, quy tắc đồng bộ → giao diện mẫu.  
**P1 — Nền tảng:** repository, dự án Next.js, migration PostgreSQL, Auth và RBAC, pipeline test.  
**P2 — Kho:** danh mục, import có xem trước, mã tự sinh, nhập/xuất/kiểm kê, dashboard.  
**P3 — Mượn trả:** tạo phiếu, duyệt/giữ chỗ, bàn giao, xác nhận trả tốt/hỏng/thiếu, lịch sử.  
**P4 — Tích hợp:** Web → Sheets, rồi Sheets → Web, conflict/retry/log và realtime web.  
**P5 — Nghiệm thu:** chạy kịch bản AC-01…AC-14, sử dụng dữ liệu mẫu, đưa link demo cho giảng viên.

Dù yêu cầu đồng bộ **hai chiều** là mục tiêu của V0.1, nên lập trình từng chiều và kiểm tra xong một chiều trước khi nối chiều còn lại.

## 14. Những quyết định cần giảng viên/Lab xác nhận

1. Ai có quyền phê duyệt Khu B, C, D và mượn dụng cụ mang ra ngoài? Có cho Inventory Manager chỉ được nhập liệu nhưng không được duyệt tại một số khu không?
2. Khu A có cần ghi nhận tổng số lượng lấy dùng hay vẫn hoàn toàn tự do? Linh kiện tiêu hao ở khu khác có cần phiếu xuất được duyệt không?
3. Khi trả thiếu, được chốt “mất/không thu hồi” ngay hay phải theo dõi đến khi giải quyết trách nhiệm? Ai được chốt?
4. Chính sách xác thực tài khoản: dùng email trường, Google sign-in hay tài khoản được Admin tạo? Thông tin cá nhân cần lưu đến mức nào?
5. Có cho sửa **số lượng tồn trực tiếp** trên Google Sheet không, hay nhập bằng một tab giao dịch để tránh mất lịch sử? Những cột nào được phép sửa hai chiều?
6. Tên và định dạng **Google Sheet trực tuyến chính thức** là gì? Ai cấp quyền cho tài khoản tích hợp? Chính sách backup/khôi phục của Lab ra sao?
7. Khi demo được duyệt, website sẽ chạy trên hosting nào và ai chịu trách nhiệm vận hành, dữ liệu, tên miền/subdomain?

## 15. Điều kiện kết thúc V0.1

V0.1 được xem là **đủ để trình bày** khi tất cả tiêu chí MUST có kiểm thử, AC-01 đến AC-14 được chạy trên môi trường demo, không có lỗi mất dữ liệu/mượn vượt tồn, và tích hợp Sheet chạy với **bản sao được cấp quyền**. V0.1 chỉ chuyển sang **vận hành thật** sau khi giảng viên/Lab duyệt quy trình, kiểm kê dữ liệu, rà soát bảo mật, backup và phân công người chịu trách nhiệm hệ thống.

---

**Nguồn đầu vào:** (1) file `Quan_Ly_Kho_Linh_Kien_Lab.xlsx`, gồm 7 sheet; (2) các quyết định sản phẩm đã trao đổi: ba role, tra cứu toàn bộ kho, mượn có duyệt, người có quyền xác nhận trả không cần thành viên đăng ký trả, trả thiếu/hỏng có ghi chú, đồng bộ hai chiều và thiết kế mở rộng.  
**Ghi chú:** Đây là tài liệu yêu cầu, chưa phải thiết kế kỹ thuật cuối cùng và không xác nhận những dữ liệu đánh dấu `[Ví dụ]` là tồn kho thực.
