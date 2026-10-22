/** Site-wide presentation constants, shared by the app and the Worker. */

/** BCP 47 language of the site's content (<html lang>, RSS, date formatting). */
export const SITE_LOCALE = "en";

/** Recent posts listed on the home page. */
export const HOME_POST_LIMIT = 5;

/** Items per project group on the home page until some are featured. */
export const HOME_PROJECT_LIMIT = 5;

/** "Read next" suggestions under a post. */
export const READ_NEXT_LIMIT = 3;

/** Items in /feed.xml. */
export const FEED_POST_LIMIT = 20;

/** How long inline "Saved ✓" confirmations stay visible. */
export const SAVED_NOTICE_MS = 2500;
