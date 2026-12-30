import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { hotelServer } from "./hotel-server.js";

export default defineConfig({ plugins: [react(), hotelServer()] });
