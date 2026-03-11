# Pen Plotter Slicer

A web-based slicer application for pen plotters, built with Vue 3, Vite, and SignalDB for browser-based data persistence.

## Features

- **Plotter Configuration**: Configure one or more pen plotters with custom settings
- **Persistent Storage**: All plotter configurations are stored in the browser using SignalDB
- **Modern UI**: Built with Element Plus for a beautiful, responsive interface

## Getting Started

### Prerequisites

- Node.js 18+ or npm

### Installation

```bash
npm install
```

### Development Server

Start the development server on `http://localhost:5173`:

```bash
npm run dev
```

### Production

Build the application for production:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

## Project Structure

- `/src` - Main application directory
  - `/views` - Route views (Configuration, Slicer)
  - `/components` - Vue components
  - `/composables` - Reusable composition functions (including SignalDB store)
  - `/router` - Vue Router configuration

## Plotter Configuration

Each plotter can be configured with the following settings:

- **Name**: Unique identifier for the plotter
- **Bed Size**: Width and height in millimeters
- **Origin Corner**: Visual selector for choosing the starting corner (top-left, top-right, bottom-left, bottom-right)
- **Axis Inversion**: Toggle inversion for X, Y, and Z axes
- **Pen Commands**:
  - Pen Up Command: G-code to lift the pen
  - Pen Down Command: G-code to lower the pen
- **Start G-code**: Commands executed at the beginning of each plot
- **End G-code**: Commands executed at the end of each plot

## Tech Stack

- **[Vue 3](https://vuejs.org/)** - Progressive JavaScript framework
- **[Vite](https://vite.dev/)** - Next generation frontend tooling
- **[Element Plus](https://element-plus.org/)** - Vue 3 UI components library
- **[Vue Router](https://router.vuejs.org/)** - Official router for Vue.js
- **[SignalDB](https://signaldb.js.org/)** - Local-first reactive database for the browser
- **[TypeScript](https://www.typescriptlang.org/)** - JavaScript with syntax for types

## Future Features

- SVG file import and preview
- Path optimization and sorting
- G-code generation
- Real-time plotting preview
- Export G-code files

## License

This project is for personal use with a Voron pen plotter attachment.
