import { queryGateway } from "../../gateway-client";

import type { BedMapSource, Floor, Hospital } from "./bed-map";

const HOSPITALS = "{ hospitals { id name floors { id name } } }";
const FLOOR = `query ($id: ID!) {
  floor(id: $id) {
    id name
    departments { id name rooms { id name corridorSide beds { id name kind state } } }
  }
}`;

export const gatewayBedMap: BedMapSource = {
  async listHospitals() {
    return (await queryGateway<{ hospitals: Hospital[] }>(HOSPITALS)).hospitals;
  },
  async findFloor(id) {
    const { floor } = await queryGateway<{ floor: Floor | null }>(FLOOR, { id });
    if (!floor) throw new Error("The floor does not exist");
    return floor;
  },
};
