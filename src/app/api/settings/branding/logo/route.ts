import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { MAX_LOGO_BYTES, validateBusinessLogo } from '@/lib/branding/logo'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const formData = await request.formData().catch(() => null)
    if (!formData) {
      return NextResponse.json(
        { error: 'Expected multipart/form-data with a logo file.' },
        { status: 400 }
      )
    }

    const file = formData.get('file')
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: 'Missing image file.' },
        { status: 400 }
      )
    }

    if (file.size > MAX_LOGO_BYTES) {
      return NextResponse.json(
        {
          error: `Logo must be ${Math.round(MAX_LOGO_BYTES / 1024)}KB or smaller.`,
        },
        { status: 400 }
      )
    }

    const bytes = new Uint8Array(await file.arrayBuffer())
    const validation = validateBusinessLogo(bytes, file.type)
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const serviceClient = createServiceClient()
    const { error } = await serviceClient
      .from('profiles')
      .update({ business_logo_data_url: validation.dataUrl })
      .eq('id', user.id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      business_logo_data_url: validation.dataUrl,
      mime_type: validation.mimeType,
      bytes: validation.byteLength,
    })
  } catch (error) {
    console.error('Failed to upload business logo:', error)
    return NextResponse.json(
      { error: 'Failed to upload business logo' },
      { status: 500 }
    )
  }
}

export async function DELETE() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()
    const { error } = await serviceClient
      .from('profiles')
      .update({ business_logo_data_url: null })
      .eq('id', user.id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ business_logo_data_url: null })
  } catch (error) {
    console.error('Failed to remove business logo:', error)
    return NextResponse.json(
      { error: 'Failed to remove business logo' },
      { status: 500 }
    )
  }
}
