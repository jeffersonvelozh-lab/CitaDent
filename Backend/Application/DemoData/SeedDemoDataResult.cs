namespace Application.DemoData;

public enum SeedDemoDataResult
{
    /// <summary>The database had no clinic data, so the demo data was created.</summary>
    Created = 1,

    /// <summary>There is already a dentist, chair, procedure or patient (active or not); nothing changed.</summary>
    DataAlreadyExists = 2,

    /// <summary>There is no clinic data, but another user already has a demo account's email; nothing changed.</summary>
    EmailAlreadyInUse = 3,
}
