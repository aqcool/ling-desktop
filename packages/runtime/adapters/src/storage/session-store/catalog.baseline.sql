CREATE TABLE input_history (
        id text primary key,
        project_id text not null,
        session_id text not null references session(id) on delete cascade,
        kind text not null,
        time_created integer not null
      );

CREATE TABLE ling_database_identity (
      scope TEXT PRIMARY KEY,
      identity TEXT NOT NULL
    );

CREATE TABLE local_setting (
        scope text not null,
        scope_id text not null,
        namespace text not null,
        key text not null,
        value text not null,
        schema_version integer not null,
        time_created integer not null,
        time_updated integer not null,
        primary key(scope, scope_id, namespace, key)
      );

CREATE TABLE model_usage (
        id text primary key,
        logical_request_id text not null,
        attempt_index integer not null default 0,
        session_id text not null references session(id) on delete cascade,
        turn_id text,
        trace_id text,
        span_id text,
        assistant_message_id text,
        parent_user_message_id text,
        query_source text not null,
        provider_id text not null,
        model_id text not null,
        variant text,
        agent text,
        mode text,
        task_type text,
        status text not null check(status in ('running', 'completed', 'error', 'cancelled')),
        started_at integer not null,
        first_token_at integer,
        completed_at integer,
        duration_ms integer,
        time_to_first_token_ms integer,
        finish_reason text,
        tool_call_count integer not null default 0,
        input_tokens integer not null default 0,
        output_tokens integer not null default 0,
        reasoning_tokens integer not null default 0,
        cache_creation_input_tokens integer not null default 0,
        cache_read_input_tokens integer not null default 0,
        provider_total_tokens integer,
        computed_total_tokens integer not null default 0,
        retry_count integer not null default 0,
        retryable integer not null default 0 check(retryable in (0, 1)),
        cancelled_by_user integer not null default 0 check(cancelled_by_user in (0, 1)),
        context_exceeded integer not null default 0 check(context_exceeded in (0, 1)),
        error_type text,
        error_code text,
        error_message text,
        raw_usage_json text,
        provider_metadata_json text
      );

CREATE TABLE "schema_migration" (id text primary key, checksum text not null, app_version text, "time_applied" integer not null);

CREATE TABLE session (
        id text primary key,
        project_id text not null,
        workspace_id text,
        parent_id text,
        slug text not null,
        directory text not null,
        path text,
        title text not null,
        version text not null,
        share_url text,
        summary_additions integer,
        summary_deletions integer,
        summary_files integer,
        summary_diffs text,
        revert text,
        permission text,
        time_created integer not null,
        time_updated integer not null,
        time_compacting integer,
        time_archived integer,
        task_type text not null default 'interactive',
        title_source text not null default 'first_input'
          check(title_source in ('default', 'first_input', 'generated', 'custom')),
        title_message_id text,
        time_title_updated integer,
        trace_id text,
        time_deleted integer,
        last_outcome text
      );

CREATE TABLE session_entry (
        id text primary key,
        session_id text not null references session(id) on delete cascade,
        type text not null,
        time_created integer not null,
        time_updated integer not null,
        data text not null
      );

CREATE TABLE session_input (
        id text primary key,
        session_id text not null references session(id) on delete cascade,
        kind text not null,
        delivery text not null check(delivery in ('startNow', 'guide', 'queue')),
        payload text not null,
        admitted_sequence integer not null,
        promoted_sequence integer,
        promoted_message_id text,
        status text not null check(status in ('admitted', 'promoted', 'cancelled', 'discarded', 'failed')),
        status_reason text,
        time_created integer not null,
        time_updated integer not null
      );

CREATE TABLE session_purge (
        session_id text primary key,
        root_id text not null,
        operation_id text not null,
        retained_artifacts text not null,
        workspace_path text not null,
        workspace_identity text,
        state text not null check(state in ('deleting', 'deleted'))
      );

CREATE TABLE session_runtime_presence (
        session_id text not null,
        owner_id text not null,
        process_id integer not null,
        primary key(session_id, owner_id)
      );

CREATE TABLE session_target (
        session_id text primary key references session(id) on delete cascade,
        target_id text not null,
        objective text not null,
        status text not null check(status in ('active', 'paused', 'budget_limited', 'complete')),
        token_budget integer,
        tokens_used integer not null default 0,
        time_used_seconds integer not null default 0,
        time_created integer not null,
        time_updated integer not null,
        summary_title text,
        active_input_id text,
        active_run_started_at integer,
        active_run_last_seen_at integer
      );

CREATE TABLE todo (
        session_id text not null references session(id) on delete cascade,
        content text not null,
        status text not null,
        priority text not null,
        position integer not null,
        time_created integer not null,
        time_updated integer not null,
        primary key(session_id, position)
      );

CREATE TABLE tool_usage (
        id text primary key,
        session_id text not null references session(id) on delete cascade,
        turn_id text,
        trace_id text,
        tool_call_id text not null,
        tool_name text not null,
        side_effect_scope text,
        read_only integer check(read_only in (0, 1)),
        destructive integer check(destructive in (0, 1)),
        approval_status text,
        status text not null check(status in ('running', 'completed', 'error', 'cancelled')),
        started_at integer not null,
        first_output_at integer,
        completed_at integer,
        duration_ms integer,
        time_to_first_output_ms integer,
        exit_code integer,
        output_bytes integer not null default 0,
        stdout_bytes integer not null default 0,
        stderr_bytes integer not null default 0,
        truncated integer not null default 0 check(truncated in (0, 1)),
        retry_count integer not null default 0,
        retryable integer not null default 0 check(retryable in (0, 1)),
        cancelled_by_user integer not null default 0 check(cancelled_by_user in (0, 1)),
        error_type text,
        error_code text,
        error_message text
      );

CREATE TABLE turn_usage (
        session_id text not null references session(id) on delete cascade,
        turn_id text not null,
        trace_id text,
        user_message_id text,
        status text not null check(status in ('running', 'completed', 'error', 'cancelled')),
        started_at integer not null,
        first_model_start_at integer,
        first_token_at integer,
        completed_at integer,
        duration_ms integer,
        time_to_first_token_ms integer,
        model_request_count integer not null default 0,
        model_retry_count integer not null default 0,
        tool_call_count integer not null default 0,
        tool_error_count integer not null default 0,
        input_tokens integer not null default 0,
        output_tokens integer not null default 0,
        reasoning_tokens integer not null default 0,
        cache_creation_input_tokens integer not null default 0,
        cache_read_input_tokens integer not null default 0,
        computed_total_tokens integer not null default 0,
        retryable integer not null default 0 check(retryable in (0, 1)),
        cancelled_by_user integer not null default 0 check(cancelled_by_user in (0, 1)),
        context_exceeded integer not null default 0 check(context_exceeded in (0, 1)),
        error_type text,
        error_code text,
        primary key(session_id, turn_id)
      );

CREATE INDEX input_history_project_time_idx
        on input_history(project_id, time_created desc, id desc);

CREATE INDEX input_history_time_idx
        on input_history(time_created desc, id desc);

CREATE INDEX local_setting_namespace_key_idx
        on local_setting(namespace, key);

CREATE INDEX local_setting_scope_idx
        on local_setting(scope, scope_id);

CREATE INDEX model_usage_query_source_idx
        on model_usage(query_source);

CREATE INDEX model_usage_session_turn_idx
        on model_usage(session_id, turn_id);

CREATE INDEX model_usage_started_model_idx
        on model_usage(started_at, provider_id, model_id);

CREATE INDEX model_usage_trace_idx
        on model_usage(trace_id);

CREATE INDEX session_entry_session_idx on session_entry(session_id);

CREATE INDEX session_entry_session_type_idx on session_entry(session_id, type);

CREATE INDEX session_entry_time_created_idx on session_entry(time_created);

CREATE INDEX session_input_session_admitted_idx
        on session_input(session_id, admitted_sequence);

CREATE INDEX session_input_session_status_idx
        on session_input(session_id, status);

CREATE INDEX session_parent_idx on session(parent_id);

CREATE INDEX session_project_idx on session(project_id);

CREATE INDEX session_purge_root_idx on session_purge(root_id);

CREATE INDEX session_task_type_idx on session(task_type);

CREATE INDEX session_trace_idx on session(trace_id);

CREATE INDEX session_workspace_idx on session(workspace_id);

CREATE INDEX todo_session_idx on todo(session_id);

CREATE UNIQUE INDEX tool_usage_session_tool_call_idx
        on tool_usage(session_id, tool_call_id);

CREATE INDEX tool_usage_session_turn_idx
        on tool_usage(session_id, turn_id);

CREATE INDEX tool_usage_started_tool_idx
        on tool_usage(started_at, tool_name);

CREATE INDEX turn_usage_started_idx
        on turn_usage(started_at);

CREATE TRIGGER session_purge_child_guard before insert on session
      when exists(select 1 from session_purge where session_id=new.parent_id)
      begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_input_history_insert before insert on input_history
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_input_history_update before update on input_history
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_insert_guard before insert on session
      when exists(select 1 from session_purge where session_id=new.id)
      begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_model_usage_insert before insert on model_usage
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_model_usage_update before update on model_usage
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_reference_session_entry_data_insert before insert on session_entry
        when exists(select 1 from session_purge where state='deleting'
          and instr(new.data, 'ling-artifact://' || session_id || '/')>0)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_reference_session_entry_data_update before update of data on session_entry
        when exists(select 1 from session_purge where state='deleting'
          and instr(new.data, 'ling-artifact://' || session_id || '/')>0)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_reference_session_input_payload_insert before insert on session_input
        when exists(select 1 from session_purge where state='deleting'
          and instr(new.payload, 'ling-artifact://' || session_id || '/')>0)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_reference_session_input_payload_update before update of payload on session_input
        when exists(select 1 from session_purge where state='deleting'
          and instr(new.payload, 'ling-artifact://' || session_id || '/')>0)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_reference_session_revert_insert before insert on session
        when exists(select 1 from session_purge where state='deleting'
          and instr(new.revert, 'ling-artifact://' || session_id || '/')>0)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_reference_session_revert_update before update of revert on session
        when exists(select 1 from session_purge where state='deleting'
          and instr(new.revert, 'ling-artifact://' || session_id || '/')>0)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_runtime_guard before insert on session_runtime_presence
      when exists(select 1 from session_purge where session_id=new.session_id)
      begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_session_entry_insert before insert on session_entry
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_session_entry_update before update on session_entry
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_session_input_insert before insert on session_input
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_session_input_update before update on session_input
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_session_target_insert before insert on session_target
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_session_target_update before update on session_target
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_todo_insert before insert on todo
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_todo_update before update on todo
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_tool_usage_insert before insert on tool_usage
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_tool_usage_update before update on tool_usage
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_turn_usage_insert before insert on turn_usage
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_turn_usage_update before update on turn_usage
        when exists(select 1 from session_purge where session_id=new.session_id)
        begin select raise(abort, 'session-data.deleting'); end;

CREATE TRIGGER session_purge_update_guard before update on session
      when exists(select 1 from session_purge where session_id=new.id or (new.parent_id is not old.parent_id and session_id=new.parent_id))
      begin select raise(abort, 'session-data.deleting'); end;
