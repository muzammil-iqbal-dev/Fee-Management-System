CREATE INDEX IF NOT EXISTS records_kind ON records(json_extract(data,'$.kind'));
CREATE INDEX IF NOT EXISTS records_student ON records(json_extract(data,'$.student'));
CREATE INDEX IF NOT EXISTS records_void ON records(json_extract(data,'$.void'));
CREATE INDEX IF NOT EXISTS records_course ON records(json_extract(data,'$.course'));
