<script setup lang="ts">
import { ref } from 'vue'
import { usePlotterStore } from '@/composables/usePlotterStore'
import { Plus, Edit, Delete } from '@element-plus/icons-vue'

const plotterStore = usePlotterStore()
const plotters = plotterStore.getPlotters()

const showForm = ref(false)
const editingPlotterId = ref<string | null>(null)

const formData = ref({
  name: '',
  bedWidth: 200,
  bedHeight: 200,
  originCorner: 'bottom-left' as 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right',
  invertX: false,
  invertY: false,
  invertZ: false,
  penUpCommand: '',
  penDownCommand: '',
  startGcode: '',
  endGcode: '',
  markerLineWidth: 0.4
})

function resetForm() {
  formData.value = {
    name: '',
    bedWidth: 200,
    bedHeight: 200,
    originCorner: 'bottom-left',
    invertX: false,
    invertY: false,
    invertZ: false,
    penUpCommand: '',
    penDownCommand: '',
    startGcode: '',
    endGcode: '',
    markerLineWidth: 0.4
  }
  editingPlotterId.value = null
}

function addNewPlotter() {
  resetForm()
  showForm.value = true
}

function editPlotter(plotter: any) {
  formData.value = { ...plotter }
  editingPlotterId.value = plotter.id
  showForm.value = true
}

function savePlotter() {
  if (editingPlotterId.value) {
    plotterStore.updatePlotter(editingPlotterId.value, formData.value)
  } else {
    plotterStore.addPlotter(formData.value)
  }
  showForm.value = false
  resetForm()
}

function cancelEdit() {
  showForm.value = false
  resetForm()
}

function deletePlotter(id: string) {
  if (confirm('Are you sure you want to delete this plotter?')) {
    plotterStore.deletePlotter(id)
  }
}

const originCorners = [
  { label: 'Top Left', value: 'top-left' },
  { label: 'Top Right', value: 'top-right' },
  { label: 'Bottom Left', value: 'bottom-left' },
  { label: 'Bottom Right', value: 'bottom-right' }
]
</script>

<template>
  <div class="w-full">
    <div class="flex justify-between items-center mb-8">
      <h1 class="text-4xl font-bold text-gray-800">Plotter Configuration</h1>
      <el-button
        v-if="!showForm"
        @click="addNewPlotter"
        type="primary"
        :icon="Plus"
        size="large"
      >
        Add Plotter
      </el-button>
    </div>

    <!-- Plotter Form -->
    <el-card v-if="showForm" class="mb-8">
      <template #header>
        <h2 class="text-2xl font-semibold m-0">
          {{ editingPlotterId ? 'Edit Plotter' : 'New Plotter' }}
        </h2>
      </template>

      <div class="flex flex-col gap-6 py-4">
        <!-- Name -->
        <div class="flex flex-col gap-2">
          <label class="font-semibold text-gray-800 text-sm">Plotter Name <span class="text-red-500">*</span></label>
          <el-input v-model="formData.name" placeholder="My Voron Plotter" />
        </div>

        <!-- Bed Size -->
        <div class="grid grid-cols-2 gap-4">
          <div class="flex flex-col gap-2">
            <label class="font-semibold text-gray-800 text-sm">Bed Width (mm) <span class="text-red-500">*</span></label>
            <el-input-number v-model="formData.bedWidth" :min="1" :controls="false" class="w-full" />
          </div>
          <div class="flex flex-col gap-2">
            <label class="font-semibold text-gray-800 text-sm">Bed Height (mm) <span class="text-red-500">*</span></label>
            <el-input-number v-model="formData.bedHeight" :min="1" :controls="false" class="w-full" />
          </div>
        </div>

        <!-- Origin Corner with Visual Selector -->
        <div class="flex flex-col gap-2">
          <label class="font-semibold text-gray-800 text-sm">Origin Corner <span class="text-red-500">*</span></label>
          <div class="grid grid-cols-2 gap-2">
            <div
              v-for="corner in originCorners"
              :key="corner.value"
              @click="formData.originCorner = corner.value as any"
              :class="[
                'border-2 rounded-lg p-4 cursor-pointer transition-all bg-white hover:border-gray-400',
                formData.originCorner === corner.value ? 'border-blue-500 bg-blue-50' : 'border-gray-300'
              ]"
            >
              <div class="flex items-center justify-center h-16 relative">
                <div
                  :class="[
                    'w-12 h-12 border-2 border-gray-500 relative',
                    {
                      'border-t-4 border-t-blue-500': !corner.value.includes('top'),
                      'border-b-4 border-b-blue-500': !corner.value.includes('bottom'),
                      'border-l-4 border-l-blue-500': !corner.value.includes('left'),
                      'border-r-4 border-r-blue-500': !corner.value.includes('right')
                    }
                  ]"
                >
                  <div
                    :class="[
                      'absolute w-2 h-2 bg-blue-500 rounded-full',
                      {
                        '-top-1 -left-1': corner.value === 'top-left',
                        '-top-1 -right-1': corner.value === 'top-right',
                        '-bottom-1 -left-1': corner.value === 'bottom-left',
                        '-bottom-1 -right-1': corner.value === 'bottom-right'
                      }
                    ]"
                  />
                </div>
              </div>
              <p class="text-center text-sm mt-2 mb-0 text-gray-600">{{ corner.label }}</p>
            </div>
          </div>
        </div>

        <!-- Axis Inversion -->
        <div class="flex flex-col gap-2">
          <label class="font-semibold text-gray-800 text-sm">Axis Inversion</label>
          <div class="flex flex-col gap-3">
            <el-checkbox v-model="formData.invertX" label="Invert X Axis" />
            <el-checkbox v-model="formData.invertY" label="Invert Y Axis" />
            <el-checkbox v-model="formData.invertZ" label="Invert Z Axis" />
          </div>
        </div>

        <!-- Pen Commands -->
        <div class="grid grid-cols-2 gap-4">
          <div class="flex flex-col gap-2">
            <label class="font-semibold text-gray-800 text-sm">Pen Up Command</label>
            <el-input v-model="formData.penUpCommand" placeholder="G0 Z5" />
          </div>
          <div class="flex flex-col gap-2">
            <label class="font-semibold text-gray-800 text-sm">Pen Down Command</label>
            <el-input v-model="formData.penDownCommand" placeholder="G0 Z0" />
          </div>
        </div>

        <!-- Marker Settings -->
        <div class="flex flex-col gap-2">
          <label class="font-semibold text-gray-800 text-sm">Marker Line Width (mm)</label>
          <el-input-number v-model="formData.markerLineWidth" :min="0.1" :max="5" :step="0.1" :precision="2" class="w-full" />
          <p class="text-xs text-gray-500 m-0">Used for calculating fill patterns</p>
        </div>

        <!-- Start/End GCode -->
        <div class="flex flex-col gap-2">
          <label class="font-semibold text-gray-800 text-sm">Start GCode</label>
          <el-input
            v-model="formData.startGcode"
            type="textarea"
            :rows="4"
            placeholder="G28 ; Home all axes"
          />
        </div>

        <div class="flex flex-col gap-2">
          <label class="font-semibold text-gray-800 text-sm">End GCode</label>
          <el-input
            v-model="formData.endGcode"
            type="textarea"
            :rows="4"
            placeholder="G28 ; Home all axes"
          />
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <el-button @click="cancelEdit">Cancel</el-button>
          <el-button type="primary" @click="savePlotter" :disabled="!formData.name">
            Save Plotter
          </el-button>
        </div>
      </template>
    </el-card>

    <!-- Plotters List -->
    <div v-if="!showForm && plotters.length > 0" class="grid gap-4">
      <el-card v-for="plotter in plotters" :key="plotter.id" class="bg-white">
        <div class="flex justify-between items-start gap-4">
          <div class="flex-1">
            <h3 class="text-xl font-semibold m-0 mb-4 text-gray-900">{{ plotter.name }}</h3>
            <div class="grid grid-cols-2 gap-4">
              <div class="flex flex-col gap-1">
                <p class="text-gray-500 text-sm m-0">Bed Size:</p>
                <p class="font-medium m-0 text-gray-700">{{ plotter.bedWidth }} × {{ plotter.bedHeight }} mm</p>
              </div>
              <div class="flex flex-col gap-1">
                <p class="text-gray-500 text-sm m-0">Origin:</p>
                <p class="font-medium m-0 text-gray-700">{{ plotter.originCorner }}</p>
              </div>
              <div class="flex flex-col gap-1">
                <p class="text-gray-500 text-sm m-0">Inverted Axes:</p>
                <p class="font-medium m-0 text-gray-700">
                  {{ [plotter.invertX && 'X', plotter.invertY && 'Y', plotter.invertZ && 'Z'].filter(Boolean).join(', ') || 'None' }}
                </p>
              </div>
            </div>
          </div>
          <div class="flex gap-2">
            <el-button :icon="Edit" circle @click="editPlotter(plotter)" />
            <el-button :icon="Delete" circle type="danger" @click="deletePlotter(plotter.id)" />
          </div>
        </div>
      </el-card>
    </div>

    <div v-if="!showForm && plotters.length === 0" class="text-center py-12 px-4">
      <p class="text-gray-500 mb-4 text-base">No plotters configured yet.</p>
      <el-button @click="addNewPlotter" type="primary" :icon="Plus">
        Add Your First Plotter
      </el-button>
    </div>
  </div>
</template>
