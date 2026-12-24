# Kindred community app

Kindred is a small Java/JSP social network prototype. It includes registration and login pages, profiles, friend requests, photo sharing, status updates, and an administrator area. The original project is a NetBeans Ant web application targeting an older Servlet/JSP stack.

## Run locally

You need a JDK compatible with the project, Apache Ant, a compatible Tomcat installation, and MySQL. The original schema is in `db/New Project 20170430 1049.sql` (the filename contains spaces). Create the `socialnetwork1` database and configure a local database account before deploying. In NetBeans, open this directory as an existing web project and set the Tomcat server. From a shell, `ant` builds the WAR when the required application server libraries are configured in NetBeans project properties.

The landing page is `web/index.html`; its responsive visual system is in `web/modern.css`. Sign-up and sign-in still use the existing JSP endpoints. Legacy pages are retained while the interface and underlying application are migrated incrementally.

## Configuration and security

This is a prototype, not a production-ready service. The legacy code has hard-coded database credentials and localhost assumptions, direct SQL string construction, old dependencies, and incomplete password/session protections. Do not expose it to the public internet with real user data. Use a least-privilege database account and isolated test data. The word-matching logic also depends on legacy local dictionary paths and should be replaced before relying on moderation decisions.

## Project notes

- [`docs/PRODUCT_AND_MIGRATION.md`](docs/PRODUCT_AND_MIGRATION.md) describes the existing capabilities, modernization priorities, and known limitations.
- The homepage is a progressive static page and remains usable without JavaScript.
- Account, post, friend, upload, and moderation flows still depend on the legacy JSP and database implementation.
