import { bedLabel, KINDS } from "../bed-map/labels";

import type { BedPlace, BedRequest, Gender, Option, Refusal, Specialty, Warning } from "./admission";

const GENDERS: Record<Gender, string> = {
  female: "Feminino",
  male: "Masculino",
  other: "Outro gênero",
  not_informed: "Gênero não informado",
};

const SPECIALTIES: Record<Specialty, string> = {
  intensive_care: "Terapia intensiva",
  internal_medicine: "Clínica médica",
  surgery: "Cirurgia",
  pediatrics: "Pediatria",
};

export const WARNINGS: Record<Warning, string> = {
  room_gender: "Sexo do quarto",
  department_specialty: "Especialidade",
};

/** Why an option cannot be chosen, or why the service said no. */
export const REFUSALS: Record<Refusal, string> = {
  bed_not_available: "O leito não está mais livre.",
  patient_already_admitted: "O paciente já tem uma internação aberta.",
  different_hospital: "O pedido é de outro hospital.",
  reserved_elsewhere: "O paciente tem outro leito reservado. A reserva precisa ser cancelada antes.",
  justification_required: "Há um alerta novo. Leia e escreva a justificativa.",
  not_found: "O pedido ou o leito não existe mais.",
};

export const placeLabel = ({ room, bed }: BedPlace) => bedLabel(room.name, bed.name);

/** In the middle of a sentence. The name of the bed keeps its capital letter. */
export const placeInText = (place: BedPlace) => placeLabel(place).replace("Leito", "leito");

export const describePlace = ({ department, floor, bed }: BedPlace) =>
  `${department.name}, ${floor.name}${bed.kind === "inpatient" ? "" : `. ${KINDS[bed.kind]}`}`;

export const describePatient = ({ patient, neededSpecialty }: BedRequest, today: Date) =>
  `${GENDERS[patient.gender]}, ${ageOn(today, patient.birthDate)}. ${
    neededSpecialty ? SPECIALTIES[neededSpecialty] : "Especialidade não informada"
  }`;

/** The gender warning only exists between female and male, so one tells the other. */
export function explain(warning: Warning, { request, place }: Option): string {
  const { name, gender } = request.patient;
  if (warning === "room_gender") {
    const other = gender === "female" ? "masculino" : "feminino";
    return `O quarto ${place.room.name} tem paciente do gênero ${other}. ${name} informou ${GENDERS[gender].toLowerCase()}.`;
  }
  const needed = request.neededSpecialty && SPECIALTIES[request.neededSpecialty].toLowerCase();
  return `A área ${place.department.name} é de outra especialidade. ${name} precisa de ${needed}.`;
}

/** `birthDate` has no time, so it is read as text: a time zone could change the day. */
export function ageOn(today: Date, birthDate: string): string {
  const [year = 0, month = 0, day = 0] = birthDate.split("-").map(Number);
  const beforeBirthday =
    today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day);
  const age = today.getFullYear() - year - (beforeBirthday ? 1 : 0);
  if (age < 1) return "menos de 1 ano";
  return age === 1 ? "1 ano" : `${age} anos`;
}

export function waitUntil(now: Date, requestedAt: string): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(requestedAt)) / 60_000));
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${minutes} min`;
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 dia" : `${days} dias`;
}
