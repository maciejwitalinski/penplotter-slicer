<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <header class="bg-white border-b border-gray-200 px-8 py-4 shadow-sm">
      <div class="max-w-screen-xl mx-auto flex justify-between items-center">
        <h1 class="text-2xl text-gray-800 font-semibold">Pen Plotter Slicer</h1>
        <nav class="flex gap-8">
          <RouterLink to="/configuration" class="nav-link">Configuration</RouterLink>
          <RouterLink to="/slicer" class="nav-link">Slicer</RouterLink>
        </nav>
      </div>
    </header>

    <main class="flex-1 max-w-screen-2xl w-full mx-auto p-8">
      <RouterView />
    </main>
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  background: #f5f5f5;
}

.nav-link {
  text-decoration: none;
  color: #666;
  font-weight: 500;
  padding: 0.5rem 1rem;
  border-radius: 6px;
  transition: all 0.2s;
}

.nav-link:hover {
  color: #333;
  background: #f5f5f5;
}

.nav-link.router-link-active {
  color: #3b82f6;
  background: #eff6ff;
}
</style>
