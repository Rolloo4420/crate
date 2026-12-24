export const VERSION = '2.4.0';
// One Google sign-in id for the whole app, made for free in Google Cloud.
// It is public by design (not a secret). Drive backup stays hidden until it is filled in.
export const GOOGLE_CLIENT_ID = '';
// True only in the look-around copy, which cannot play music, use the camera or save files.
export const PREVIEW = false;
/* Skipping the info and photographing a stack are not out yet. Tests turn them on. */
export const SKIP = globalThis.localStorage?.getItem('crate-skip') === 'on';
export const SPLIT_AT = 15000;
