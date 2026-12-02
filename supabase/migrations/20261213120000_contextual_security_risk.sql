do $migration$
declare
  v_definition text;
  v_updated_definition text;
  v_old_rule_pattern constant text :=
    'if[[:space:]]+greatest[[:space:]]*[(][[:space:]]*v_source_300[[:space:]]*,[[:space:]]*v_endpoint_300[[:space:]]*[)][[:space:]]*>=[[:space:]]*v_critical_300[[:space:]]+then[[:space:]]+v_severity[[:space:]]*:=[[:space:]]*''critical'';[[:space:]]+end[[:space:]]+if;';
  v_contextual_rule_pattern constant text :=
    'if[[:space:]]+greatest[[:space:]]*[(][[:space:]]*v_source_300[[:space:]]*,[[:space:]]*v_endpoint_300[[:space:]]*[)][[:space:]]*>=[[:space:]]*v_critical_300[[:space:]]+and[[:space:]]+coalesce[(]p_suspected_automation,[[:space:]]+false[)][[:space:]]+and[[:space:]]+v_endpoint_diversity[[:space:]]*>=[[:space:]]*3[[:space:]]+then[[:space:]]+v_severity[[:space:]]*:=[[:space:]]*''critical'';[[:space:]]+end[[:space:]]+if;';
  v_old_rule_count integer;
  v_contextual_rule_count integer;
begin
  v_definition := pg_get_functiondef(
    'public.consume_security_rate_limit(text,text,text,text,text,text,text,text,text,text,text,text,text,boolean,uuid)'::regprocedure
  );

  select count(*) into v_old_rule_count
  from regexp_matches(v_definition, v_old_rule_pattern, 'g');
  select count(*) into v_contextual_rule_count
  from regexp_matches(v_definition, v_contextual_rule_pattern, 'g');

  if v_contextual_rule_count = 1 and v_old_rule_count = 0 then
    return;
  end if;
  if v_old_rule_count <> 1 or v_contextual_rule_count <> 0 then
    raise exception 'Could not safely locate exactly one volume-only security severity rule';
  end if;

  v_updated_definition := regexp_replace(
    v_definition,
    v_old_rule_pattern,
    'if greatest(v_source_300, v_endpoint_300) >= v_critical_300' ||
      E'\n     and coalesce(p_suspected_automation, false)' ||
      E'\n     and v_endpoint_diversity >= 3 then' ||
      E'\n    v_severity := ''critical'';' ||
      E'\n  end if;',
    'g'
  );
  if v_updated_definition = v_definition then
    raise exception 'Contextual security severity rule was not applied';
  end if;

  select count(*) into v_old_rule_count
  from regexp_matches(v_updated_definition, v_old_rule_pattern, 'g');
  select count(*) into v_contextual_rule_count
  from regexp_matches(v_updated_definition, v_contextual_rule_pattern, 'g');
  if v_old_rule_count <> 0 or v_contextual_rule_count <> 1 then
    raise exception 'Contextual security severity rule did not pass post-replacement validation';
  end if;

  execute v_updated_definition;
end
$migration$;
