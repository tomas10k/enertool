-- Enertool v2, migration 16: name the two original power hubs. They were labeled
-- "Power" when each had its own home box (the code carried the hub); in the power
-- table the label is the hub name.
update public.indicators set label = 'ERCOT North', code = 'ERCOT' where slug = 'ercot_north';
update public.indicators set label = 'PJM West', code = 'PJM' where slug = 'pjm_west';
