-- 마진 시뮬레이터 입력(인건비 포함, item 121): admin-reports 버킷의 admin-only/ 아래는 exec 가 읽지 못하게.
-- 사이트는 서비스 키로 읽어 admin 응답에만 실음. 나머지 경로의 admin, exec 읽기는 그대로(20261009_admin_reports.sql)
drop policy if exists "admin_reports_read" on storage.objects;
create policy "admin_reports_read" on storage.objects for select to authenticated
  using (
    bucket_id = 'admin-reports'
    and (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
      or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'exec' and name not like 'admin-only/%')
    )
  );
