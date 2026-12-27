/** What the screen needs to know. How it is obtained is decided elsewhere. */
export interface SystemStatus {
  isReady(): Promise<boolean>;
}
