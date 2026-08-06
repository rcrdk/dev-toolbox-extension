const TEST_COOKIE_KEYS = ["@DEV:USER_ID_OVERRIDE"];
const TEST_COOKIE_VALUE_REGEX = /^\d+$/;
const BADGE_COLOR = "#d93025";

function isTestCookieValue(value) {
  return Boolean(value) && TEST_COOKIE_VALUE_REGEX.test(value);
}
