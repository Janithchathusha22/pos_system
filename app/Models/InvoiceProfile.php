<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'user_id', 'business_name', 'profession', 'heading', 'subheading',
    'phone', 'email', 'website', 'address', 'tax_no',
    'logo_path', 'header_image_path', 'signature_image_path',
    'template', 'primary_color', 'secondary_color', 'header_style',
    'bank_details', 'default_terms', 'default_footer',
    'invoice_prefix', 'next_number', 'currency', 'default_locale',
    'show_logo', 'show_header_image', 'show_signature',
])]
class InvoiceProfile extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'next_number' => 'integer',
            'show_logo' => 'boolean',
            'show_header_image' => 'boolean',
            'show_signature' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return array<string, mixed>
     */
    public function toBrandingSnapshot(): array
    {
        return [
            'business_name' => $this->business_name,
            'profession' => $this->profession,
            'heading' => $this->heading,
            'subheading' => $this->subheading,
            'phone' => $this->phone,
            'email' => $this->email,
            'website' => $this->website,
            'address' => $this->address,
            'tax_no' => $this->tax_no,
            'logo_path' => $this->logo_path,
            'header_image_path' => $this->header_image_path,
            'signature_image_path' => $this->signature_image_path,
            'template' => $this->template,
            'primary_color' => $this->primary_color,
            'secondary_color' => $this->secondary_color,
            'header_style' => $this->header_style,
            'bank_details' => $this->bank_details,
            'terms' => $this->default_terms,
            'footer' => $this->default_footer,
            'show_logo' => $this->show_logo,
            'show_header_image' => $this->show_header_image,
            'show_signature' => $this->show_signature,
        ];
    }
}
