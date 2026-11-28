import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AuthPage from "../pages/AuthPage";
import AssistantPanel from "../components/AssistantPanel";
import ComparisonPage from "../pages/ComparisonPage";
import { AuthProvider } from "../hooks/useAuth";

describe("GCU Navigate Frontend Tests", () => {
  beforeEach(() => {
    localStorage.clear();
    global.fetch = vi.fn((url) => {
      const u = String(url);
      if (u.includes("/api/auth/admin-setup-status")) {
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve(JSON.stringify({ admin_exists: true, requires_bootstrap_secret: false })),
        });
      }
      if (u.includes("/api/demo-graph")) {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                is_demo: true,
                nodes: [
                  { location_id: "DEMO_GATE", location_name: "Main Gate (Demo)" },
                  { location_id: "DEMO_WEST", location_name: "West Block Entrance (Demo)" },
                ],
                edges: [],
              })
            ),
        });
      }
      if (u.includes("/api/locations")) {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                locations: [
                  { location_id: "GCU023", location_name: "Front Office" },
                  { location_id: "GCU004", location_name: "Computer Science Department" },
                ],
                total_count: 75,
              })
            ),
        });
      }
      if (u.includes("/api/paths")) {
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve(JSON.stringify({ verified_count: 0, pending_count: 18, paths: [] })),
        });
      }
      if (u.includes("/api/compare-algorithms")) {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                dataset_is_demo: true,
                dataset_label: "Sample / Demonstration Campus Graph",
                from_name: "Main Gate (Demo)",
                to_name: "West Block Entrance (Demo)",
                graph_node_count: 14,
                graph_verified_edge_count: 18,
                results: [
                  {
                    algorithm: "A*",
                    connected: true,
                    total_distance_m: 145.2,
                    hop_count: 4,
                    nodes_explored: 5,
                    edges_processed: 12,
                    execution_time_ms: 0.12,
                    peak_memory_kb: 4.5,
                    negative_cycle_detected: false,
                    path: ["DEMO_GATE", "DEMO_WEST"],
                  },
                ],
                notes: { "A*": "Informed heuristic search" },
              })
            ),
        });
      }
      if (u.includes("/api/assistant/query")) {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                query: "Where is the library?",
                answer: "I found multiple matching locations: Library, Reference Library.",
                intent: "clarify",
                needs_clarification: true,
                matches: [
                  { location_id: "GCU022", location_name: "Library", building_block: "", floor: "", category: "Academic" },
                  { location_id: "GCU056", location_name: "Reference Library", building_block: "", floor: "", category: "Academic" },
                ],
                suggested_destination: null,
                engine: "dataset-nlu",
                external_ai_connected: false,
              })
            ),
        });
      }
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve("{}"),
      });
    });
  });

  it("renders login and registration tabs with password visibility toggle", async () => {
    render(
      <AuthProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <AuthPage />
        </MemoryRouter>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("GCU Navigate")).toBeInTheDocument();
    });
    expect(screen.getByText("Sign In")).toBeInTheDocument();
    expect(screen.getByText("Student Sign Up")).toBeInTheDocument();

    const pwdInput = screen.getByPlaceholderText("Enter password");
    expect(pwdInput).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByLabelText("Show password"));
    expect(pwdInput).toHaveAttribute("type", "text");
  });

  it("queries AI assistant and renders clarification matches", async () => {
    const onSelect = vi.fn();
    render(<AssistantPanel onSelectDestination={onSelect} />);

    const input = screen.getByPlaceholderText(/Ask e\.g\./i);
    fireEvent.change(input, { target: { value: "Where is the library?" } });
    fireEvent.submit(input.closest("form"));

    await waitFor(() => {
      expect(screen.getByText("Library")).toBeInTheDocument();
      expect(screen.getByText("Reference Library")).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByText("Select")[0]);
    expect(onSelect).toHaveBeenCalledWith("GCU022");
  });

  it("renders Algorithm Comparison page with real executed metrics table", async () => {
    render(
      <AuthProvider>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ComparisonPage />
        </MemoryRouter>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Shortest-Path Algorithm Comparison/i)).toBeInTheDocument();
      expect(screen.getByText("145.2 m")).toBeInTheDocument();
    });
  });
});
