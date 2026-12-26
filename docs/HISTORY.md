# History

The original was a college project: about 60 JSP pages with SQL written into them, a MySQL database, and a filter that looked words up in a text file. It could no longer run without the author's own `C:\` folders, a 2010-era Tomcat and MySQL 5.

The rewrite keeps the ideas and none of the code. The last version of the original is in git at commit `554d733`.

## Where things went

| Original                                             | Now                                          |
| ---------------------------------------------------- | -------------------------------------------- |
| `block.jsp`, `JazzySpellChecker`, `find.txt`         | `src/moderation/`                            |
| `new_m`, `buser` tables of blocked messages          | `cases`, with reasons, appeals and decisions |
| `notify.jsp`, `allow.jsp`, `deny.jsp`                | Safety → Written to you                      |
| `adminuser.jsp`, `filterwordslist.jsp`               | Moderation → Words                           |
| `blockuserlist.jsp`                                  | Moderation → Queue and People                |
| `status.jsp`, `holder*.jsp`, `userpage*.jsp`         | Feed, photos and profiles                    |
| `upload*.jsp`, photos stored in the database         | Photos on posts, stored as files             |
| `findfriend.jsp`, `request*.jsp`, `viewrequest*.jsp` | Friends, with Friends and Family circles     |
| Contributor, disseminator and stakeholder pages      | Wall posts, sharing and @mentions            |
| `forget.jsp`                                         | Reset link by email                          |

## Problems that are gone

- Passwords were stored as plain text, and the administrator was `admin` / `admin`
- Every query could be attacked through its input (SQL injection), and posts could run scripts in other people's browsers
- Any word containing a digit or symbol was blocked, so "see you at 5" could not be posted
- After one blocked post, every later post failed until the person went back to their home page

## Left behind on purpose

The old database dumps held real names, email addresses, passwords and photos, and the source held a Gmail password. They are not part of the new project, **but they are still in the git history**, which anyone who can read the repository can download.

> **To do:** change that Gmail password and any password reused from the dump. To remove the files from history, use [git-filter-repo](https://github.com/newren/git-filter-repo) and force-push. That rewrites every commit, so agree on it with anyone who has a copy.
