using Domain.Clinical;
using Domain.Patients;
using Domain.Scheduling;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public sealed class ClinicalNoteConfiguration : IEntityTypeConfiguration<ClinicalNote>
{
    public void Configure(EntityTypeBuilder<ClinicalNote> builder)
    {
        builder.ToTable("clinical_notes");

        builder.HasKey(n => n.Id);
        builder.Property(n => n.Id).ValueGeneratedNever();

        builder.HasOne<Patient>().WithMany().HasForeignKey(n => n.PatientId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Dentist>().WithMany().HasForeignKey(n => n.DentistId).OnDelete(DeleteBehavior.Restrict);

        builder.Property(n => n.Text).HasMaxLength(ClinicalNote.TextMaxLength).IsRequired();
        builder.Property(n => n.WrittenAt);

        // Notes are read per patient, by date.
        builder.HasIndex(n => new { n.PatientId, n.WrittenAt });
    }
}
