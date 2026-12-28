using Domain.Clinical;
using Domain.Patients;
using Domain.Scheduling;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public sealed class OdontogramEntryConfiguration : IEntityTypeConfiguration<OdontogramEntry>
{
    public void Configure(EntityTypeBuilder<OdontogramEntry> builder)
    {
        // The same limits as the domain (RN-13), for rows written without going through it.
        builder.ToTable("odontogram_entries", table =>
        {
            table.HasCheckConstraint(
                "ck_odontogram_entries_tooth_number",
                "(tooth_number / 10 between 1 and 4 and tooth_number % 10 between 1 and 8) "
                + "or (tooth_number / 10 between 5 and 8 and tooth_number % 10 between 1 and 5)");
            table.HasCheckConstraint("ck_odontogram_entries_surface", "surface between 1 and 5");

            // Conditions 1 to 5 belong to a surface; 6 to 9, to the whole tooth.
            table.HasCheckConstraint(
                "ck_odontogram_entries_condition",
                "(surface is not null and condition between 1 and 5) "
                + "or (surface is null and condition between 6 and 9)");
        });

        builder.HasKey(e => e.Id);
        builder.Property(e => e.Id).ValueGeneratedNever();

        builder.HasOne<Patient>().WithMany().HasForeignKey(e => e.PatientId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Dentist>().WithMany().HasForeignKey(e => e.DentistId).OnDelete(DeleteBehavior.Restrict);

        builder.Property(e => e.Tooth)
            .HasColumnName("tooth_number")
            .HasConversion(tooth => (short)tooth.Value, value => ToothNumber.From(value))
            .IsRequired();
        builder.Property(e => e.Surface).HasConversion<short>();
        builder.Property(e => e.Condition).HasConversion<short>();
        builder.Property(e => e.RecordedAt);

        // The odontogram is worked out from all the entries of a patient, by date.
        builder.HasIndex(e => new { e.PatientId, e.RecordedAt });
    }
}
