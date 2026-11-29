// Where the game is running, for the few things that differ by device.

/**
 * The Edge browser on an Xbox console (add ?xbox to the address to try the console layout on a PC).
 * On the console the controller is a mouse pointer until the player holds the Menu button and
 * chooses "Use game controls"; only then does the page see the sticks and buttons.
 */
export const XBOX = /Xbox/i.test(navigator.userAgent) || new URLSearchParams(location.search).has('xbox');
