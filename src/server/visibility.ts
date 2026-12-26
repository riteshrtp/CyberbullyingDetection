import { type SQL, sql } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { blocks, friendships, posts, users } from "./db";

/** True when neither person has blocked the other. */
export const notBlocked = (viewerId: string, other: AnySQLiteColumn | SQL) => sql`not exists (
  select 1 from ${blocks} b
  where (b.blocker_id = ${viewerId} and b.blocked_id = ${other})
     or (b.blocker_id = ${other} and b.blocked_id = ${viewerId})
)`;

const isActive = (id: AnySQLiteColumn) =>
  sql`exists (select 1 from ${users} a where a.id = ${id} and a.suspended_at is null)`;

/**
 * The one definition of who can see a post. Every query that returns posts, photos, comments
 * or likes goes through it. For wall posts the audience is that of the wall's owner.
 */
export function visibleTo(viewerId: string): SQL {
  const space = sql`coalesce(${posts.wallOwnerId}, ${posts.authorId})`;
  return sql`(
    ${posts.status} = 'published'
    and ${isActive(posts.authorId)}
    and ${notBlocked(viewerId, posts.authorId)}
    and ${notBlocked(viewerId, space)}
    and (
      ${posts.authorId} = ${viewerId}
      or ${space} = ${viewerId}
      or ${posts.audience} = 'public'
      or (${posts.audience} in ('friends', 'family') and exists (
        select 1 from ${friendships} f
        where f.user_id = ${space} and f.friend_id = ${viewerId}
          and (${posts.audience} = 'friends' or f.circle = 'family')
      ))
    )
  )`;
}
