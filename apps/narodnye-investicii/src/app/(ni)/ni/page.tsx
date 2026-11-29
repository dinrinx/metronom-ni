import { redirect } from "next/navigation";

// Отдельной стартовой страницы «Народного предзаказа» нет: вход только из Метронома.
export default function NiRootPage() {
  redirect("/");
}
