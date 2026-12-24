# Product and migration notes

## Current product

The application combines a basic social network with a word-list based post filter. JSP pages implement registration, login, profiles, friend requests, status updates, photo uploads, notifications, and admin word-list pages. `block.jsp` routes status text through `JazzySpellChecker`; this is a lexical check and spelling heuristic, not contextual cyberbullying classification.

## Modernization completed here

- Replaced the dated login homepage with a responsive, accessible landing and sign-in page.
- Added keyboard-friendly native form labels, autocomplete hints, required fields, responsive layout, and reduced reliance on inline presentation markup.
- Added project setup, risk notes, and a migration plan.

## Recommended implementation order

1. **Stabilize and secure the backend.** Upgrade the Java/Servlet/Tomcat baseline, move scriptlets into controllers and services, use prepared statements, externalize database configuration, hash passwords with a modern password hash, add CSRF protection, validate uploads, and escape user-generated output.
2. **Make core flows reliable.** Add schema migrations and constraints; fix registration, authentication, password recovery, status publishing, friend actions, and image upload/view behavior. Replace direct query-string status submission with POST forms and server-side validation.
3. **Replace the filter design.** Normalize text consistently, support configurable categories and multilingual input, and provide an explainable decision with confidence. Use a review queue for uncertain cases and appeals; keep moderators in control of consequential actions.
4. **Complete the product experience.** Responsive shared navigation, feed pagination, privacy settings, accessible notifications, reporting, moderation audit history, and clear empty/error/loading states.
5. **Add delivery confidence.** Unit and integration tests, accessibility checks, dependency scanning, structured logs, backups, and documented development/deployment environments.

## Known limitations

The existing application targets a dated Java EE stack and uses JSP scriptlets extensively. Many pages embed database access and HTML together. The supplied SQL dump contains example user and moderation data. Database credentials are hard-coded in source. Several helper classes use machine-specific Windows paths. These issues need a coordinated backend migration; the new homepage does not by itself remediate them.
