import { openWithToken } from "@/server/member-link";

export const GET = async (request: Request, { params }: RouteContext<"/mijn/ritten/[id]/annuleren">) => openWithToken(request, (await params).id, "/aanvraag/annuleren");
