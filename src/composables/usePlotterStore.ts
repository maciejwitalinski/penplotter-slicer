import { Collection } from "@signaldb/core";
import { ref, type Ref } from "vue";

export interface Plotter {
  id: string;
  name: string;
  bedWidth: number;
  bedHeight: number;
  originCorner: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  invertX: boolean;
  invertY: boolean;
  invertZ: boolean;
  penUpCommand: string;
  penDownCommand: string;
  startGcode: string;
  endGcode: string;
  markerLineWidth: number;
}

const STORAGE_KEY = "penplotter_plotters";

// Simple localStorage persistence
const saveToStorage = (data: Plotter[]) => {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
};

const loadFromStorage = (): Plotter[] => {
  if (typeof window !== "undefined") {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        // Failed to parse stored plotters
      }
    }
  }
  return [];
};

let plottersCollection: Collection<Plotter> | null = null;
let plottersRef: Ref<Plotter[]> | null = null;

function getCollection() {
  if (!plottersCollection && typeof window !== "undefined") {
    plottersCollection = new Collection<Plotter>();
    plottersRef = ref<Plotter[]>([]);
    
    // Load initial data from localStorage
    const storedPlotters = loadFromStorage();
    storedPlotters.forEach((plotter) => {
      plottersCollection!.insert(plotter);
    });
    plottersRef.value = storedPlotters;
  }
  return plottersCollection;
}

export function usePlotterStore() {
  const collection = getCollection();

  if (!plottersRef) {
    plottersRef = ref<Plotter[]>([]);
  }

  const getPlotters = () => {
    return plottersRef!;
  };

  const refreshPlotters = () => {
    if (collection && plottersRef) {
      plottersRef.value = collection.find().fetch();
      saveToStorage(plottersRef.value);
    }
  };

  const addPlotter = (plotter: Omit<Plotter, "id">) => {
    if (!collection) return;
    const id = crypto.randomUUID();
    collection.insert({ ...plotter, id } as Plotter);
    refreshPlotters();
  };

  const updatePlotter = (id: string, plotter: Omit<Partial<Plotter>, "id">) => {
    if (!collection) return;
    collection.updateOne({ id }, { $set: plotter });
    refreshPlotters();
  };

  const deletePlotter = (id: string) => {
    if (!collection) return;
    collection.removeOne({ id });
    refreshPlotters();
  };

  const getPlotterById = (id: string): Plotter | undefined => {
    if (!collection) return undefined;
    return collection.findOne({ id });
  };

  // Initial load
  refreshPlotters();

  return {
    getPlotters,
    addPlotter,
    updatePlotter,
    deletePlotter,
    getPlotterById,
  };
}
