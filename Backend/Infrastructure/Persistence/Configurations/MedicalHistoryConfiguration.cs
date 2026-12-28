using Domain.Clinical;
using Domain.Patients;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public sealed class MedicalHistoryConfiguration : IEntityTypeConfiguration<MedicalHistory>
{
    public void Configure(EntityTypeBuilder<MedicalHistory> builder)
    {
        builder.ToTable("medical_histories", table =>
        {
            table.HasCheckConstraint("ck_medical_histories_blood_type", "blood_type between 1 and 8");
        });

        builder.HasKey(h => h.Id);
        builder.Property(h => h.Id).ValueGeneratedNever();

        // One history per patient: the relationship is one to one, so the index on patient_id is unique.
        builder.HasOne<Patient>()
            .WithOne()
            .HasForeignKey<MedicalHistory>(h => h.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Property(h => h.BloodType).HasConversion<short>();
        builder.Property(h => h.Allergies).HasMaxLength(MedicalHistory.TextMaxLength);
        builder.Property(h => h.MedicalConditions).HasMaxLength(MedicalHistory.TextMaxLength);
        builder.Property(h => h.CurrentMedications).HasMaxLength(MedicalHistory.TextMaxLength);
        builder.Property(h => h.Observations).HasMaxLength(MedicalHistory.TextMaxLength);
    }
}
