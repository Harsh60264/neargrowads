-- Keep automatic Resend alerts disabled when the owner disables security email alerts.
do $migration$
declare
  v_definition text;
  v_updated_definition text;
  v_old_automatic text :=
    'if v_auto_block_created and coalesce((v_settings ->> ''notifyAutomaticBlocks'')::boolean, true) and';
  v_new_automatic text :=
    'if coalesce((v_settings ->> ''securityEmailAlertsEnabled'')::boolean, true)
     and v_auto_block_created
     and coalesce((v_settings ->> ''notifyAutomaticBlocks'')::boolean, true) and';
  v_old_critical text :=
    'elsif v_severity = ''critical'' and';
  v_new_critical text :=
    'elsif coalesce((v_settings ->> ''securityEmailAlertsEnabled'')::boolean, true)
        and v_severity = ''critical'' and';
begin
  v_definition := pg_get_functiondef(
    'public.consume_security_rate_limit(text,text,text,text,text,text,text,text,text,text,text,text,text,boolean,uuid)'::regprocedure
  );
  if length(v_definition) - length(replace(v_definition, 'securityEmailAlertsEnabled', '')) >= 2 then
    return;
  end if;
  v_updated_definition := replace(v_definition, v_old_automatic, v_new_automatic);
  v_updated_definition := replace(v_updated_definition, v_old_critical, v_new_critical);
  if v_updated_definition = v_definition or
     length(v_updated_definition) - length(replace(v_updated_definition, 'securityEmailAlertsEnabled', '')) < 2 then
    raise exception 'Could not safely connect the global email-alert setting to automatic notification claims';
  end if;
  execute v_updated_definition;
end
$migration$;
