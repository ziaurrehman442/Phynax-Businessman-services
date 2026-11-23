import type { ComponentType } from "react";
import type { AuthResponse } from "../../api";

export type RoutedPageProps = {
  user: AuthResponse["user"];
  navigate: (page: string) => void;
};

export type RoutedPageComponent = ComponentType<RoutedPageProps>;
export type PageRegistry = Record<string, RoutedPageComponent>;
