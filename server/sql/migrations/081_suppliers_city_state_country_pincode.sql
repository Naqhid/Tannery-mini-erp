-- Fill city, state, country and pincode for suppliers seeded by 080.
-- Values were taken from the end of each address / GSTIN state code.
-- Idempotent. Only fills columns that are currently NULL/empty, so manual edits are kept.
-- Also links country_id / state_id / city_id when a master row with the same name exists
-- (no master rows are created; unmatched ones stay NULL).

DROP TEMPORARY TABLE IF EXISTS tmp_sup_loc;
CREATE TEMPORARY TABLE tmp_sup_loc (
  code    VARCHAR(20)  NOT NULL PRIMARY KEY,
  city    VARCHAR(100) NULL,
  state   VARCHAR(100) NULL,
  country VARCHAR(100) NULL,
  pincode VARCHAR(10)  NULL
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO tmp_sup_loc (code, city, state, country, pincode) VALUES
('SUP-I001','RANIPET','Tamil Nadu','India','632403'),
('SUP-I002','RANIPET','Tamil Nadu','India','632403'),
('SUP-I003','AGRA','Uttar Pradesh','India','282007'),
('SUP-I004','CHENNAI','Tamil Nadu','India','600112'),
('SUP-I005','CHENGALPET','Tamil Nadu','India','603202'),
('SUP-I006','RANIPET','Tamil Nadu','India',NULL),
('SUP-I007','VELLORE','Tamil Nadu','India','632006'),
('SUP-I008','RANIPET','Tamil Nadu','India','632403'),
('SUP-I009','AGRA','Uttar Pradesh','India','282007'),
('SUP-I010','CHENNAI','Tamil Nadu','India','600032'),
('SUP-I011','CHENNAI','Tamil Nadu','India','600128'),
('SUP-I012','RANIPET','Tamil Nadu','India','632403'),
('SUP-I013','CHENNAI','Tamil Nadu','India','600127'),
('SUP-I014','CHENNAI','Tamil Nadu','India','600044'),
('SUP-I015','WALAJAPET','Tamil Nadu','India','632513'),
('SUP-I016','RANIPET','Tamil Nadu','India','632403'),
('SUP-I017',NULL,NULL,'South Korea',NULL),
('SUP-I018','New Delhi','Delhi','India','110087'),
('SUP-I019','VELLORE','Tamil Nadu','India','632006'),
('SUP-I020','VASAI','Maharashtra','India','401202'),
('SUP-I021','GUDIYATHAM','Tamil Nadu','India','632601'),
('SUP-I022','AGRA','Uttar Pradesh','India','282007'),
('SUP-I023',NULL,NULL,'Indonesia',NULL),
('SUP-I024','HO CHI MINH CITY',NULL,'Vietnam','70000'),
('SUP-I026','AMBUR','Tamil Nadu','India','635802'),
('SUP-I027','CHENNAI','Tamil Nadu','India','600003'),
('SUP-I028','Yashio-shi','Saitama','Japan',NULL),
('SUP-I029','KOLKATA','West Bengal','India',NULL),
('SUP-I030','RANIPET','Tamil Nadu','India','632401'),
('SUP-I031',NULL,NULL,'Vietnam',NULL),
('SUP-I032','VILLUPURAM','Tamil Nadu','India','605111'),
('SUP-I034','RANIPET','Tamil Nadu','India','632401'),
('SUP-I035','CHENNAI','Tamil Nadu','India','600089'),
('SUP-I036','PERANAMPUT','Tamil Nadu','India','635810'),
('SUP-I037','RANIPET','Tamil Nadu','India','632403'),
('SUP-I038','AMBUR','Tamil Nadu','India','635802'),
('SUP-I039','CHENNAI','Tamil Nadu','India','600003'),
('SUP-I040','CHENNAI','Tamil Nadu','India','600056'),
('SUP-I041','Dong Nai City',NULL,'Vietnam',NULL),
('SUP-I042','RANIPET','Tamil Nadu','India','632401'),
('SUP-I043','RANIPET','Tamil Nadu','India','632403'),
('SUP-I044','RANIPET','Tamil Nadu','India','632401'),
('SUP-I046','RANIPET','Tamil Nadu','India','632513'),
('SUP-I047','RANIPET','Tamil Nadu','India','632403'),
('SUP-I049','RANIPET','Tamil Nadu','India','632401'),
('SUP-I051','AGRA','Uttar Pradesh','India','282007'),
('SUP-I052','RANIPET','Tamil Nadu','India','632401'),
('SUP-I053','RANIPET','Tamil Nadu','India','632403'),
('SUP-I054','RANIPET','Tamil Nadu','India','632404'),
('SUP-I055','AMBUR','Tamil Nadu','India','635811'),
('SUP-I056','AMBUR','Tamil Nadu','India','635802'),
('SUP-I057','MELVISHARAM','Tamil Nadu','India','632509'),
('SUP-I059','RANIPET','Tamil Nadu','India','632403'),
('SUP-I060','CHENNAI','Tamil Nadu','India','601201'),
('SUP-I061','CHENNAI','Tamil Nadu','India','600003'),
('SUP-I062','CHENNAI','Tamil Nadu','India','600077'),
('SUP-I064','RANIPET','Tamil Nadu','India','632405'),
('SUP-I065','SUKARAJA',NULL,'Indonesia','16710'),
('SUP-I066','AGRA','Uttar Pradesh','India','282007'),
('SUP-I067','VENGLIE','Tamil Nadu','India','635812'),
('SUP-I068','CHENNAI','Tamil Nadu','India','600053'),
('SUP-I069','CHENNAI','Tamil Nadu','India','600126'),
('SUP-I070','AMBUR','Tamil Nadu','India','635811'),
('SUP-I071','CHENNAI','Tamil Nadu','India','600034'),
('SUP-I072','CHENNAI','Tamil Nadu','India','600044'),
('SUP-I073','CHENNAI','Tamil Nadu','India','600044'),
('SUP-I074','RANIPET','Tamil Nadu','India','632403'),
('SUP-I075','RANIPET','Tamil Nadu','India','632403'),
('SUP-I076','RANIPET','Tamil Nadu','India','632403'),
('SUP-I077','CHENNAI','Tamil Nadu','India','600003'),
('SUP-I078','BANGALORE','Karnataka','India','560037'),
('SUP-I079','UNNAO','Uttar Pradesh','India','209801'),
('SUP-I080','SINGAPORE',NULL,'Singapore','730775'),
('SUP-I081','BENGALURU','Karnataka','India','560001'),
('SUP-I083','CHENNAI','Tamil Nadu','India','600007'),
('SUP-I084','RANIPET','Tamil Nadu','India','632403'),
('SUP-I085','GURUGRAM','Haryana','India','122016'),
('SUP-I086','CHENNAI','Tamil Nadu','India','600122'),
('SUP-I087','KOLKATA','West Bengal','India','700014'),
('SUP-I089','CHENNAI','Tamil Nadu','India','600044'),
('SUP-I090','RANIPET','Tamil Nadu','India','632403'),
('SUP-I092','RANIPET','Tamil Nadu','India','632403'),
('SUP-I093','RANIPET','Tamil Nadu','India','632403');

-- Text columns (fill only when empty)
UPDATE suppliers s
JOIN tmp_sup_loc t ON t.code = s.code
SET s.city    = IF(s.city    IS NULL OR s.city    = '', t.city,    s.city),
    s.state   = IF(s.state   IS NULL OR s.state   = '', t.state,   s.state),
    s.country = IF(s.country IS NULL OR s.country = '', t.country, s.country),
    s.pincode = IF(s.pincode IS NULL OR s.pincode = '', t.pincode, s.pincode);

-- Master links (only when a master row with the same name exists)
UPDATE suppliers s
JOIN tmp_sup_loc t ON t.code = s.code
JOIN countries c ON c.name = t.country
SET s.country_id = c.id
WHERE s.country_id IS NULL;

UPDATE suppliers s
JOIN tmp_sup_loc t ON t.code = s.code
JOIN countries c ON c.name = t.country
JOIN states st ON st.name = t.state AND st.country_id = c.id
SET s.state_id = st.id
WHERE s.state_id IS NULL;

UPDATE suppliers s
JOIN tmp_sup_loc t ON t.code = s.code
JOIN countries c ON c.name = t.country
JOIN states st ON st.name = t.state AND st.country_id = c.id
JOIN cities ci ON ci.name = t.city AND ci.state_id = st.id
SET s.city_id = ci.id
WHERE s.city_id IS NULL;

DROP TEMPORARY TABLE IF EXISTS tmp_sup_loc;
