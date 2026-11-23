ALTER TABLE platform_services ADD COLUMN image_data MEDIUMTEXT NULL AFTER description;
ALTER TABLE service_sub_services ADD COLUMN image_data MEDIUMTEXT NULL AFTER description;
