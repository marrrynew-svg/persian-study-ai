-- Pending application: Cloud must be healthy before this migration is applied.
ALTER TABLE public.plan_exam_setup ADD COLUMN IF NOT EXISTS plan_revision integer NOT NULL DEFAULT 0;
CREATE TABLE public.plan_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
 exam_setup_id uuid NOT NULL, revision integer NOT NULL, plan jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.plan_versions TO authenticated;
GRANT ALL ON public.plan_versions TO service_role;
ALTER TABLE public.plan_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read plan versions" ON public.plan_versions FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners create plan versions" ON public.plan_versions FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE INDEX plan_versions_owner_created_idx ON public.plan_versions(user_id, created_at DESC);
CREATE FUNCTION public.bump_study_plan_revision() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
 UPDATE public.plan_exam_setup SET plan_revision=plan_revision+1 WHERE user_id=COALESCE(NEW.user_id,OLD.user_id) AND is_active;
 RETURN COALESCE(NEW,OLD);
END; $$;
CREATE TRIGGER bump_plan_on_block_change AFTER INSERT OR UPDATE OR DELETE ON public.plan_block_v2 FOR EACH ROW EXECUTE FUNCTION public.bump_study_plan_revision();
CREATE TRIGGER bump_plan_on_session_change AFTER INSERT OR UPDATE OR DELETE ON public.study_sessions FOR EACH ROW EXECUTE FUNCTION public.bump_study_plan_revision();

CREATE FUNCTION public.activate_study_plan(p_exam_id uuid, p_expected_revision integer, p_plan jsonb, p_analysis jsonb, p_wizard jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
 uid uuid := auth.uid(); eid uuid; current_revision integer := 0;
 d jsonb; b jsonb; w jsonb; sid uuid; today date := (now() AT TIME ZONE 'Asia/Tehran')::date;
 previous jsonb; total integer; completed integer;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
 SELECT id,plan_revision INTO eid,current_revision FROM public.plan_exam_setup WHERE user_id=uid AND is_active ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
 current_revision:=COALESCE(current_revision,0);
 IF current_revision<>p_expected_revision THEN RAISE EXCEPTION 'PLAN_CHANGED'; END IF;
 IF jsonb_typeof(p_plan->'daily')<>'array' OR jsonb_array_length(p_plan->'daily')=0 OR jsonb_array_length(p_plan->'daily')>90 THEN RAISE EXCEPTION 'INVALID_PLAN'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_plan->'daily') x GROUP BY x->>'date' HAVING count(*)>1) THEN RAISE EXCEPTION 'DUPLICATE_DAY'; END IF;
 SELECT jsonb_build_object('daily',COALESCE(jsonb_agg(to_jsonb(pd) || jsonb_build_object('plan_block_v2',(SELECT COALESCE(jsonb_agg(to_jsonb(pb)),'[]'::jsonb) FROM public.plan_block_v2 pb WHERE pb.daily_id=pd.id AND pb.user_id=uid))),'[]'::jsonb)) INTO previous FROM public.plan_daily_v2 pd WHERE pd.user_id=uid;
 IF eid IS NOT NULL THEN INSERT INTO public.plan_versions(user_id,exam_setup_id,revision,plan) VALUES(uid,eid,current_revision,previous); END IF;
 IF p_wizard IS NOT NULL THEN
   IF (p_wizard->'exam'->>'exam_date')::date<=today OR trim(p_wizard->'exam'->>'exam_name')='' THEN RAISE EXCEPTION 'INVALID_EXAM'; END IF;
   UPDATE public.plan_exam_setup SET is_active=false WHERE user_id=uid AND is_active;
   INSERT INTO public.plan_exam_setup(user_id,exam_name,exam_type,exam_date,exam_time,is_active)
   VALUES(uid,p_wizard->'exam'->>'exam_name',p_wizard->'exam'->>'exam_type',(p_wizard->'exam'->>'exam_date')::date,NULLIF(p_wizard->'exam'->>'exam_time','')::time,true) RETURNING id INTO eid;
   FOR b IN SELECT * FROM jsonb_array_elements(p_wizard->'subjects') LOOP
     INSERT INTO public.plan_subject_inputs(user_id,exam_setup_id,subject_name,chapters_total,pages_left,tests_left,notes_left,video_minutes_left,current_level,importance,coefficient,target_percent,order_index)
     VALUES(uid,eid,b->>'subject_name',(b->>'chapters_total')::integer,(b->>'pages_left')::integer,(b->>'tests_left')::integer,(b->>'notes_left')::integer,(b->>'video_minutes_left')::integer,b->>'current_level',(b->>'importance')::integer,(b->>'coefficient')::numeric,(b->>'target_percent')::numeric,0);
   END LOOP;
   INSERT INTO public.plan_study_style(user_id,daily_hours_available,real_focus_hours,wake_time,sleep_time,has_school,has_university,has_work,weekend_free,reading_speed,learning_mode,focus_minutes,test_days_per_week,review_count_per_week)
   VALUES(uid,(p_wizard->'style'->>'daily_hours_available')::numeric,(p_wizard->'style'->>'real_focus_hours')::numeric,(p_wizard->'style'->>'wake_time')::time,(p_wizard->'style'->>'sleep_time')::time,(p_wizard->'style'->>'has_school')::boolean,(p_wizard->'style'->>'has_university')::boolean,(p_wizard->'style'->>'has_work')::boolean,(p_wizard->'style'->>'weekend_free')::boolean,p_wizard->'style'->>'reading_speed',p_wizard->'style'->>'learning_mode',(p_wizard->'style'->>'focus_minutes')::integer,(p_wizard->'style'->>'test_days_per_week')::integer,(p_wizard->'style'->>'review_count_per_week')::integer)
   ON CONFLICT(user_id) DO UPDATE SET daily_hours_available=EXCLUDED.daily_hours_available,real_focus_hours=EXCLUDED.real_focus_hours,wake_time=EXCLUDED.wake_time,sleep_time=EXCLUDED.sleep_time,has_school=EXCLUDED.has_school,has_university=EXCLUDED.has_university,has_work=EXCLUDED.has_work,weekend_free=EXCLUDED.weekend_free,reading_speed=EXCLUDED.reading_speed,learning_mode=EXCLUDED.learning_mode,focus_minutes=EXCLUDED.focus_minutes,test_days_per_week=EXCLUDED.test_days_per_week,review_count_per_week=EXCLUDED.review_count_per_week;
 ELSE
   IF eid IS NULL OR eid IS DISTINCT FROM p_exam_id OR NOT EXISTS(SELECT 1 FROM public.plan_exam_setup WHERE id=eid AND user_id=uid AND exam_date>today) THEN RAISE EXCEPTION 'EXAM_EXPIRED'; END IF;
 END IF;
 FOR d IN SELECT * FROM jsonb_array_elements(p_plan->'daily') LOOP
   IF (d->>'date')::date<today THEN RAISE EXCEPTION 'PAST_DAY'; END IF;
   INSERT INTO public.plan_daily_v2(user_id,exam_setup_id,date,total_planned_minutes,phase,heat_score,is_simulation_day,is_recovery_day,day_goal)
   VALUES(uid,eid,(d->>'date')::date,0,d->>'phase',(d->>'heat_score')::numeric,(d->>'is_simulation_day')::boolean,(d->>'is_recovery_day')::boolean,d->>'day_goal')
   ON CONFLICT(user_id,date) DO UPDATE SET exam_setup_id=EXCLUDED.exam_setup_id,phase=EXCLUDED.phase,heat_score=EXCLUDED.heat_score,is_simulation_day=EXCLUDED.is_simulation_day,is_recovery_day=EXCLUDED.is_recovery_day,day_goal=EXCLUDED.day_goal RETURNING id INTO sid;
   DELETE FROM public.plan_block_v2 WHERE user_id=uid AND daily_id=sid AND status<>'done' AND done_minutes=0 AND NOT is_locked;
   FOR b IN SELECT * FROM jsonb_array_elements(d->'blocks') LOOP
     IF NULLIF(b->>'id','') IS NOT NULL THEN
       IF NOT EXISTS(SELECT 1 FROM public.plan_block_v2 WHERE id=(b->>'id')::uuid AND user_id=uid AND daily_id=sid AND (status='done' OR done_minutes>0 OR is_locked)) THEN RAISE EXCEPTION 'PROTECTED_BLOCK_CHANGED'; END IF;
       CONTINUE;
     END IF;
     IF (b->>'study_minutes')::numeric<0 OR (b->>'review_minutes')::numeric<0 OR (b->>'recovery_minutes')::numeric<0 OR NULLIF(b->>'suggested_start_time','') IS NULL OR (b->>'suggested_end_time')::time<=(b->>'suggested_start_time')::time THEN RAISE EXCEPTION 'INVALID_BLOCK'; END IF;
     IF EXISTS(SELECT 1 FROM public.plan_block_v2 WHERE user_id=uid AND daily_id=sid AND suggested_start_time IS NOT NULL AND suggested_end_time IS NOT NULL AND suggested_start_time<(b->>'suggested_end_time')::time AND suggested_end_time>(b->>'suggested_start_time')::time) THEN RAISE EXCEPTION 'TIME_CONFLICT'; END IF;
     INSERT INTO public.plan_block_v2(user_id,daily_id,subject_name,topic,pages,tests,study_minutes,review_minutes,recovery_minutes,block_order,status,block_type,suggested_start_time,suggested_end_time,is_locked,rationale)
     VALUES(uid,sid,b->>'subject_name',b->>'topic',COALESCE((b->>'pages')::integer,0),COALESCE((b->>'tests')::integer,0),(b->>'study_minutes')::integer,(b->>'review_minutes')::integer,(b->>'recovery_minutes')::integer,(b->>'block_order')::integer,'pending',b->>'block_type',(b->>'suggested_start_time')::time,(b->>'suggested_end_time')::time,COALESCE((b->>'is_locked')::boolean,false),b->>'rationale');
   END LOOP;
   SELECT COALESCE(sum(study_minutes+review_minutes+recovery_minutes),0),COALESCE(sum(done_minutes),0) INTO total,completed FROM public.plan_block_v2 WHERE daily_id=sid AND user_id=uid;
   UPDATE public.plan_daily_v2 SET total_planned_minutes=total,total_done_minutes=completed WHERE id=sid AND user_id=uid;
 END LOOP;
 DELETE FROM public.plan_weekly_v2 WHERE user_id=uid AND week_end>=today;
 FOR w IN SELECT * FROM jsonb_array_elements(p_plan->'weekly') LOOP
   INSERT INTO public.plan_weekly_v2(user_id,exam_setup_id,week_start,week_end,week_index,phase,weekly_goal,target_minutes,coverage,milestones,rationale)
   VALUES(uid,eid,(w->>'week_start')::date,(w->>'week_end')::date,(w->>'week_index')::integer,w->>'phase',w->>'weekly_goal',(w->>'target_minutes')::integer,w->'coverage',w->'milestones',w->>'rationale');
 END LOOP;
 INSERT INTO public.plan_monthly_v2(user_id,exam_setup_id,month_start,month_end,total_days,phases,weekly_milestones,heatmap,readiness_forecast,predicted_readiness_percent,rationale)
 VALUES(uid,eid,(p_plan->'monthly'->>'month_start')::date,(p_plan->'monthly'->>'month_end')::date,(p_plan->'monthly'->>'total_days')::integer,p_plan->'monthly'->'phases',p_plan->'monthly'->'weekly_milestones',p_plan->'monthly'->'heatmap','[]'::jsonb,NULL,p_plan->'monthly'->>'rationale');
 INSERT INTO public.plan_analysis(user_id,exam_setup_id,total_required_minutes,total_available_minutes,days_left,pressure_score,risk_level,reasoning)
 VALUES(uid,eid,(p_analysis->>'total_required_minutes')::integer,(p_analysis->>'total_available_minutes')::integer,(p_analysis->>'days_left')::integer,(p_analysis->>'pressure_score')::numeric,p_analysis->>'risk_level',p_analysis);
 IF p_wizard IS NOT NULL THEN INSERT INTO public.plan_wizard_state(user_id,completed,current_step,answers) VALUES(uid,true,99,p_wizard) ON CONFLICT(user_id) DO UPDATE SET completed=true,current_step=99,answers=EXCLUDED.answers; END IF;
 UPDATE public.plan_exam_setup SET plan_revision=current_revision+1 WHERE id=eid AND user_id=uid;
 RETURN jsonb_build_object('exam_id',eid,'revision',current_revision+1);
END; $$;
REVOKE EXECUTE ON FUNCTION public.activate_study_plan(uuid,integer,jsonb,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.activate_study_plan(uuid,integer,jsonb,jsonb,jsonb) TO authenticated;
