-- Fixtures for the local demo only. Fixed UUIDs keep saved items stable on restart.
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'lab_catalog_demo' OR current_user <> 'lab_dev' THEN
    RAISE EXCEPTION 'Local demo database required';
  END IF;
END $$;

INSERT INTO zones (code, name) VALUES
  ('A', 'Linh kiện phổ thông'), ('B', 'Module thành viên'),
  ('C', 'Nghiên cứu và dự án'), ('D', 'Thiết bị đặc biệt'), ('TOOLS', 'Dụng cụ')
ON CONFLICT (code) DO NOTHING;

INSERT INTO categories (name) VALUES
  ('Vi điều khiển'), ('Cảm biến'), ('Máy tính nhúng'), ('Điều khiển động cơ'),
  ('Linh kiện thụ động'), ('Dụng cụ đo'), ('Động cơ'), ('Phụ kiện'), ('Robot')
ON CONFLICT (name) DO NOTHING;

WITH data(n, name, model, cat, unit, art, description, specs) AS (VALUES
  (1,'ESP32-S3 DevKitC-1','ESP32-S3','Vi điều khiển','kit','esp','Kit phát triển có kết nối không dây, dùng cho các dự án IoT và điều khiển robot.','Wi-Fi 2.4 GHz · Bluetooth LE · USB'),
  (2,'Cảm biến siêu âm HC-SR04','HC-SR04','Cảm biến','cái','sonar','Đo khoảng cách để hỗ trợ robot tránh vật cản.','5 V · Trig / Echo · 2–400 cm'),
  (3,'Arduino Uno R3','ATmega328P','Vi điều khiển','kit','uno','Board thực hành lập trình đầu vào, đầu ra và đọc tín hiệu cảm biến.','16 MHz · 14 chân digital · 6 chân analog'),
  (4,'Raspberry Pi 4 Model B','RPi 4B','Máy tính nhúng','bộ','pi','Máy tính nhúng dùng cho thị giác máy tính và điều khiển robot.','4 GB RAM · USB 3.0 · Ethernet'),
  (5,'Module IMU MPU6050','GY-521','Cảm biến','cái','imu','Module đo gia tốc và vận tốc góc cho robot tự cân bằng.','I2C · 3 trục gia tốc · 3 trục con quay'),
  (6,'Module điều khiển L298N','L298N','Điều khiển động cơ','cái','driver','Điều khiển chiều quay và tốc độ của hai động cơ DC.','Cầu H kép · PWM'),
  (7,'Đồng hồ vạn năng số','DT-830B','Dụng cụ đo','máy','meter','Đo điện áp, dòng điện và điện trở tại bàn thực hành.','Kèm 2 que đo · Pin 9 V'),
  (8,'ESP32-C3 Super Mini','ESP32-C3','Vi điều khiển','chiếc','mini','Board Wi-Fi cỡ nhỏ cho các ứng dụng IoT.','USB-C · Wi-Fi · Bluetooth LE'),
  (9,'Điện trở 10 kΩ 1/4 W','10k','Linh kiện thụ động','con','resistor','Điện trở cắm dùng trên breadboard và mạch thử.','10 kΩ · 0,25 W · 5%'),
  (10,'Động cơ servo SG90','SG90','Động cơ','cái','servo','Servo mini dùng cho các cơ cấu quay nhẹ.','9 g · PWM · Góc quay 180°'),
  (11,'STM32 NUCLEO-F411RE','STM32F411RE','Vi điều khiển','kit','nucleo','Kit thực hành vi điều khiển STM32 và gỡ lỗi qua ST-LINK.','Cortex-M4 · ST-LINK · USB'),
  (12,'Kit NXP S32K144','S32K144','Vi điều khiển','kit','nxp','Kit thực hành lập trình nhúng ô tô và giao tiếp CAN.','Cortex-M4F · CAN · UART'),
  (13,'ESP8266 D1 Mini','D1 Mini','Vi điều khiển','chiếc','d1','Board kết nối mạng không dây cho mô hình IoT.','ESP8266 · Wi-Fi · Micro USB'),
  (14,'Điện trở 10 kΩ 1/2 W','10k','Linh kiện thụ động','con','resistor','Điện trở cắm loại nửa watt.','10 kΩ · 0,5 W · 5%'),
  (15,'Breadboard 830 điểm','MB-102','Phụ kiện','chiếc','bread','Bảng cắm thử mạch không cần hàn.','830 điểm · Bước chân 2,54 mm'),
  (16,'Xe robot hai bánh','2WD','Robot','bộ','robot','Xe thực hành điều khiển vi sai và tránh vật cản.','2 bánh chủ động · Khung xe · Động cơ DC'),
  (17,'Cảm biến nhiệt độ SHT30','GY-SHT30','Cảm biến','cái','imu','Cảm biến nhiệt độ và độ ẩm môi trường.','Giao tiếp I2C · Cảm biến số')
)
INSERT INTO components(id, name, model, category_id, unit, image_path, description, specs)
SELECT ('00000000-0000-4000-8000-' || lpad(d.n::text,12,'0'))::uuid,
  d.name, d.model, c.id, unit, 'demo/' || art, description, specs
FROM data d JOIN categories c ON c.name = d.cat
ON CONFLICT (id) DO NOTHING;

WITH data(n, part, zone, location, qty, state) AS (VALUES
  (1,1,'B','Tủ 01 · Hộp 03',12,'Tốt'),
  (2,2,'B','Tủ 02 · Hộp 01',8,'Tốt'),
  (3,3,'B','Tủ 01 · Hộp 02',0,'Đã qua sử dụng'),
  (4,4,'C','Tủ kính · Ngăn 02',3,'Tốt'),
  (5,5,'B','Tủ 02 · Hộp 04',NULL,'Chưa đánh giá'),
  (6,6,'B','Tủ 03 · Hộp 05',6,'Tốt'),
  (7,7,'TOOLS','Bàn kỹ thuật · Ngăn 01',4,'Tốt'),
  (8,8,'B','Tủ 01 · Hộp 06',2,'Đã qua sử dụng'),
  (9,9,'A','Kệ 01 · Khay 02',150,'Mới'),
  (10,10,'B','Tủ 03 · Hộp 02',9,'Tốt'),
  (11,11,'C','Tủ kính · Ngăn 01',3,'Tốt'),
  (12,12,'C','Tủ kính · Ngăn 03',2,'Mới'),
  (13,13,'B','Tủ 01 · Hộp 05',5,'Tốt'),
  (14,14,'A','Kệ 01 · Khay 03',80,'Mới'),
  (15,15,'A',NULL,NULL,NULL),
  (16,16,'D','Tủ robot · Tầng 01',1,'Tốt'),
  (17,17,'B','Tủ 02 · Hộp 03',0,'Đã qua sử dụng'),
  (18,1,'C','Tủ kính · Ngăn 04',2,'Tốt')
)
INSERT INTO inventory(id, component_id, zone_id, location, available, condition, last_counted_at)
SELECT ('10000000-0000-4000-8000-' || lpad(d.n::text,12,'0'))::uuid,
  ('00000000-0000-4000-8000-' || lpad(d.part::text,12,'0'))::uuid, z.id,
  location, qty, state, CASE WHEN qty IS NOT NULL THEN CURRENT_TIMESTAMP END
FROM data d JOIN zones z ON d.zone = z.code
ON CONFLICT (component_id,zone_id) DO NOTHING;
COMMIT;
