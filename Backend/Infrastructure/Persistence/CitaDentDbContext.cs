using Application.Appointments;
using Application.Common;
using Domain.Appointments;
using Domain.Clinical;
using Domain.Common;
using Domain.Patients;
using Domain.Procedures;
using Domain.Scheduling;
using Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence;

/// <summary>Also the unit of work: SaveChangesAsync writes every pending change in one transaction.</summary>
public class CitaDentDbContext(DbContextOptions<CitaDentDbContext> options, TimeProvider timeProvider)
    : DbContext(options), IUnitOfWork
{
    private const string CreatedAtProperty = "CreatedAt";
    private const string UpdatedAtProperty = "UpdatedAt";

    public DbSet<Procedure> Procedures => Set<Procedure>();

    public DbSet<Patient> Patients => Set<Patient>();

    public DbSet<Dentist> Dentists => Set<Dentist>();

    public DbSet<Chair> Chairs => Set<Chair>();

    public DbSet<ScheduleBlock> ScheduleBlocks => Set<ScheduleBlock>();

    public DbSet<Appointment> Appointments => Set<Appointment>();

    public DbSet<User> Users => Set<User>();

    public DbSet<MedicalHistory> MedicalHistories => Set<MedicalHistory>();

    public DbSet<ClinicalNote> ClinicalNotes => Set<ClinicalNote>();

    public DbSet<OdontogramEntry> OdontogramEntries => Set<OdontogramEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Needed by the exclusion constraints that prevent overlapping appointments (RN-02, RN-03).
        modelBuilder.HasPostgresExtension("btree_gist");

        // One configuration class per entity, picked up automatically from this assembly.
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(CitaDentDbContext).Assembly);

        // Every table carries CreatedAt and UpdatedAt. They are not part of the domain model,
        // so they are shadow properties that SaveChanges fills in. Only domain entities get them:
        // value objects such as TimeRange are complex types, and touching them here would turn them into tables.
        var entityTypes = modelBuilder.Model.GetEntityTypes()
            .Where(t => !t.IsOwned() && typeof(Entity<Guid>).IsAssignableFrom(t.ClrType))
            .ToList();

        foreach (var entityType in entityTypes)
        {
            modelBuilder.Entity(entityType.ClrType).Property<DateTimeOffset>(CreatedAtProperty);
            modelBuilder.Entity(entityType.ClrType).Property<DateTimeOffset>(UpdatedAtProperty);
        }
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        ApplyAuditTimestamps();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    /// <summary>
    /// Saves in one transaction. An appointment that overlaps another one of the same dentist or chair is
    /// rejected by the database (SqlState 23P01) and turned into <see cref="ScheduleConflictException"/>, so the
    /// use cases never see EF or Npgsql types. Only here: use cases save through IUnitOfWork, which is async.
    /// </summary>
    public override async Task<int> SaveChangesAsync(
        bool acceptAllChangesOnSuccess,
        CancellationToken cancellationToken = default)
    {
        ApplyAuditTimestamps();

        try
        {
            return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
        }
        catch (DbUpdateException exception) when (AppointmentOverlapConstraints.Find(exception) is { } conflict)
        {
            throw new ScheduleConflictException(conflict, exception);
        }
    }

    private void ApplyAuditTimestamps()
    {
        var now = timeProvider.GetUtcNow();

        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.Metadata.FindProperty(UpdatedAtProperty) is null)
            {
                continue;
            }

            if (entry.State == EntityState.Added)
            {
                entry.Property(CreatedAtProperty).CurrentValue = now;
                entry.Property(UpdatedAtProperty).CurrentValue = now;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Property(UpdatedAtProperty).CurrentValue = now;
            }
        }
    }
}