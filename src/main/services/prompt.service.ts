// Prompt template engine for image generation
// Supports variables like {output_count}, {style_direction}, etc.

export interface PromptVariables {
  taskId?: string
  outputCount?: number
  styleDirection?: string
  category?: string
  productType?: string
  editInstruction?: string
  referenceSubject?: string
  [key: string]: string | number | undefined
}

// Default prompt template
export const DEFAULT_PROMPT_TEMPLATE = `Generate a high-quality image variation based on the reference.

Task ID: {taskId}

Requirements:
{requirements}

Style Direction: {styleDirection}
{additionalInstructions}

// Task ID: {taskId}`

export function buildPrompt(
  basePrompt: string,
  variables: PromptVariables
): string {
  let prompt = basePrompt
  
  // Replace variables
  for (const [key, value] of Object.entries(variables)) {
    if (value !== undefined) {
      prompt = prompt.replace(new RegExp(`\\{${key}\\}`, 'gi'), String(value))
    }
  }
  
  return prompt
}

export function buildDefaultPrompt(variables: PromptVariables): string {
  const requirements = [
    variables.outputCount ? `Create ${variables.outputCount} variations` : 'Create variations',
    variables.category ? `Category: ${variables.category}` : '',
    variables.productType ? `Product type: ${variables.productType}` : '',
  ].filter(Boolean).join('\n')
  
  const additionalInstructions = [
    variables.editInstruction ? `Edit instructions: ${variables.editInstruction}` : '',
    'Maintain the core subject and composition from the reference',
    'Vary the lighting, angle, background, and style appropriately',
  ].filter(Boolean).join('\n')
  
  return buildPrompt(DEFAULT_PROMPT_TEMPLATE, {
    ...variables,
    requirements,
    additionalInstructions,
    taskId: variables.taskId ? `IMG-TASK-${variables.taskId}` : ''
  })
}

// Generate task ID
export function generateTaskId(): string {
  const timestamp = Date.now().toString(36).toUpperCase()
  const random = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `IMG-TASK-${timestamp}-${random}`
}
