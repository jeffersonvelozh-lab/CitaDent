using Domain.Clinical;
using Infrastructure.Persistence.Repositories;
using Xunit;
using static Infrastructure.Tests.TestData;

namespace Infrastructure.Tests;

/// <summary>All data is fictitious.</summary>
public class OdontogramRepositoryTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task ListByPatientId_ReturnsOnlyTheEntriesOfThatPatientOldestFirst()
    {
        var patient = NewPatient();
        var other = NewPatient();
        var (user, dentist) = NewDentist();
        fixture.Save(patient, other, user, dentist);

        OdontogramEntry Entry(Guid patientId, ToothCondition condition, int hour) => OdontogramEntry.Create(
            patientId, dentist.Id, ToothNumber.From(16), ToothSurface.Occlusal, condition, MondayAt(hour, 0));

        var second = Entry(patient.Id, ToothCondition.Restoration, 11);
        var first = Entry(patient.Id, ToothCondition.Caries, 9);

        await using (var context = fixture.CreateContext())
        {
            var repository = new OdontogramRepository(context);
            repository.Add(second);
            repository.Add(first);
            repository.Add(Entry(other.Id, ToothCondition.Fracture, 10));
            await context.SaveChangesAsync();
        }

        await using var reading = fixture.CreateContext();
        var entries = await new OdontogramRepository(reading).ListByPatientIdAsync(patient.Id);

        Assert.Equal([first.Id, second.Id], entries.Select(e => e.Id));
        Assert.Empty(reading.ChangeTracker.Entries());
    }

    [Fact]
    public async Task ListByPatientId_WithoutEntries_ReturnsAnEmptyList()
    {
        await using var context = fixture.CreateContext();

        Assert.Empty(await new OdontogramRepository(context).ListByPatientIdAsync(fixture.SeedPatient.Id));
    }
}
