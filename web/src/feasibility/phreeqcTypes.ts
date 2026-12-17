export interface PhreeqcInstance {
  loadDatabaseString(database: string): number
  runString(input: string): number
  getComponentCount(): number
  getSelectedOutputRowCount(): number
  getSelectedOutputColumnCount(): number
  getSelectedOutputValue(row: number, column: number): string | number | null
}

export interface PhreeqcModule {
  Phreeqc: new () => PhreeqcInstance
}

export type PhreeqcModuleFactory = (options: {
  wasmBinary: Uint8Array
  print?: (text: string) => void
  printErr?: (text: string) => void
}) => Promise<PhreeqcModule>
