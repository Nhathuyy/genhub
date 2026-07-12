import * as XLSX from 'xlsx'

export interface XlsxRow {
  project?: string
  category?: string
  taskName?: string
  prompt?: string
  referenceImage?: string
  editInstruction?: string
  outputCount?: number
  folderName?: string
  status?: string
  note?: string
  styleDirection?: string
}

// Import Excel file
export async function importXlsx(filePath: string): Promise<XlsxRow[]> {
  const workbook = XLSX.readFile(filePath)
  const sheetName = workbook.SheetNames[0]
  const worksheet = workbook.Sheets[sheetName]
  const data = XLSX.utils.sheet_to_json(worksheet)
  
  return data.map((row: any) => ({
    project: row.project || row.Project || row.project_name || '',
    category: row.category || row.Category || '',
    taskName: row.taskName || row.task_name || row.TaskName || row['Task Name'] || '',
    prompt: row.prompt || row.Prompt || row.prompt_text || '',
    referenceImage: row.referenceImage || row.reference_image || row['Reference Image'] || '',
    editInstruction: row.editInstruction || row.edit_instruction || row['Edit Instruction'] || '',
    outputCount: parseInt(row.outputCount || row.output_count || row.OutputCount || row['Output Count'] || '1'),
    folderName: row.folderName || row.folder_name || row.FolderName || row['Folder Name'] || '',
    status: row.status || row.Status || '',
    note: row.note || row.Note || '',
    styleDirection: row.styleDirection || row.style_direction || row.StyleDirection || row['Style Direction'] || ''
  })).filter(row => row.prompt || row.taskName)
}

// Export tasks to Excel
export async function exportXlsx(tasks: any[], outputPath: string): Promise<void> {
  const data = tasks.map(task => ({
    'Project': task.project?.name || '',
    'Category': task.category || '',
    'Task Name': task.name || '',
    'Prompt': task.prompt || '',
    'Reference Image': task.referenceImagePath || '',
    'Edit Instruction': task.editInstruction || '',
    'Output Count': task.outputCount || 1,
    'Folder Name': task.folderName || '',
    'Status': task.status || '',
    'Note': task.note || '',
    'Style Direction': task.styleDirection || '',
    'Created At': task.createdAt ? new Date(task.createdAt).toISOString() : ''
  }))
  
  const worksheet = XLSX.utils.json_to_sheet(data)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Tasks')
  
  // Set column widths
  worksheet['!cols'] = [
    { wch: 20 }, // Project
    { wch: 15 }, // Category
    { wch: 30 }, // Task Name
    { wch: 50 }, // Prompt
    { wch: 30 }, // Reference Image
    { wch: 30 }, // Edit Instruction
    { wch: 12 }, // Output Count
    { wch: 20 }, // Folder Name
    { wch: 12 }, // Status
    { wch: 30 }, // Note
    { wch: 20 }, // Style Direction
    { wch: 20 }, // Created At
  ]
  
  XLSX.writeFile(workbook, outputPath)
}

// Export template Excel file
export async function exportTemplate(outputPath: string): Promise<void> {
  const template = [
    {
      project: 'My Project',
      category: 'Fashion',
      taskName: 'Product Photo 1',
      prompt: 'Generate a professional product photo of a...',
      referenceImage: '',
      editInstruction: '',
      outputCount: 4,
      folderName: 'batch-001',
      status: 'DRAFT',
      note: '',
      styleDirection: 'Studio Lighting'
    },
    {
      project: 'My Project',
      category: 'Fashion',
      taskName: 'Product Photo 2',
      prompt: 'Generate a professional product photo of a...',
      referenceImage: '',
      editInstruction: '',
      outputCount: 4,
      folderName: 'batch-001',
      status: 'DRAFT',
      note: '',
      styleDirection: 'Natural Light'
    }
  ]
  
  const data = template.map(row => ({
    'project': row.project,
    'category': row.category,
    'taskName': row.taskName,
    'prompt': row.prompt,
    'referenceImage': row.referenceImage,
    'editInstruction': row.editInstruction,
    'outputCount': row.outputCount,
    'folderName': row.folderName,
    'status': row.status,
    'note': row.note,
    'styleDirection': row.styleDirection
  }))
  
  const worksheet = XLSX.utils.json_to_sheet(data)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Tasks')
  
  worksheet['!cols'] = [
    { wch: 20 }, // project
    { wch: 15 }, // category
    { wch: 30 }, // taskName
    { wch: 50 }, // prompt
    { wch: 30 }, // referenceImage
    { wch: 30 }, // editInstruction
    { wch: 12 }, // outputCount
    { wch: 20 }, // folderName
    { wch: 12 }, // status
    { wch: 30 }, // note
    { wch: 20 }, // styleDirection
  ]
  
  XLSX.writeFile(workbook, outputPath)
}
