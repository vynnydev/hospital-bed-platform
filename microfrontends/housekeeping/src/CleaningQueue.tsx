import "./style";

import { gatewayCleaning } from "./features/cleaning/gateway-cleaning";
import { QueuePage } from "./features/cleaning/QueuePage";

/** What this app offers to the shell. */
export default function CleaningQueue() {
  return <QueuePage source={gatewayCleaning} />;
}
