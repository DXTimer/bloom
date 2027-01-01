/** The id of the Task that names a server's worker, for a `remote_dispatches` row called `row`. A message
 *  to that worker later is a Task only the server has, so it keeps the name it was started with. */
export const remoteWorkerTaskSql = (row: string): string =>
  `COALESCE((SELECT own.id FROM tasks own WHERE own.id = ${row}.task_id),
    (SELECT named.id FROM remote_dispatches earlier JOIN tasks named ON named.id = earlier.task_id
      WHERE earlier.creator_orca_session_id = ${row}.creator_orca_session_id
        AND earlier.environment_id = ${row}.environment_id
        AND earlier.worktree_id = ${row}.worktree_id AND earlier.rowid < ${row}.rowid
      ORDER BY earlier.rowid DESC LIMIT 1))`
