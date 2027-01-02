import "./style";

import { gatewayAdmission } from "./features/admission/gateway-admission";
import { gatewayBedActions } from "./features/bed-actions/gateway-bed-actions";
import { BedMapPage } from "./features/bed-map/BedMapPage";
import { gatewayBedMap } from "./features/bed-map/gateway-bed-map";

/** What this app offers to the shell. */
export default function BedMap() {
  return <BedMapPage source={gatewayBedMap} admission={gatewayAdmission} actions={gatewayBedActions} />;
}
