export async function uploadPostImage(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('image', file)

  const response = await $fetch<{ image: string }>('/api/posts/image', {
    method: 'POST',
    body: formData,
  })

  return response.image
}
