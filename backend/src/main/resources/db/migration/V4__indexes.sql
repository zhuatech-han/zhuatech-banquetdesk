-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
CREATE INDEX event_daily ON q_booking(event_day,service_key,phase);
CREATE INDEX event_presence ON q_booking(phase,arrived);

CREATE TABLE q_room (
 event_code VARCHAR(16) NOT NULL,
 room_no INT NOT NULL CHECK (room_no BETWEEN 1 AND 48),
 booking_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(event_code,room_no),
 FOREIGN KEY(booking_id) REFERENCES q_booking(id)
);
CREATE INDEX booking_rooms ON q_room(booking_id);
